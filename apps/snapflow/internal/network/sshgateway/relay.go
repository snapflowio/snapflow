// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sshgateway

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"golang.org/x/crypto/ssh"
)

const (
	clientPeer            = "client"
	sandboxPeer           = "sandbox"
	channelLimitExhausted = "the SSH connection has too many open channels"
)

func (s *Service) handleConnection(ctx context.Context, conn net.Conn) {
	defer s.closeQuietly(ctx, "SSH client connection", conn)
	serverConn, chans, reqs, grant, err := s.handshake(ctx, conn)
	if err != nil {
		s.logRejection(ctx, err)
		return
	}
	defer s.closeQuietly(ctx, "SSH server connection", serverConn)
	expiry := time.AfterFunc(time.Until(grant.expiresAt), func() {
		s.log.InfoContext(ctx, "Closing an SSH connection whose access grant expired", "sandboxID", grant.sandboxID)
		s.closeQuietly(ctx, "SSH server connection", serverConn)
	})
	go s.rejectGlobalRequests(reqs)
	connectionContext, cancel := context.WithCancel(ctx)
	var watcher sync.WaitGroup
	defer func() {
		cancel()
		watcher.Wait()
		expiry.Stop()
	}()
	watcher.Go(func() { s.watchGrant(connectionContext, serverConn, expiry) })
	backend := &sandboxBackend{service: s, sandboxID: grant.sandboxID}
	s.serveChannels(connectionContext, chans, backend)
}

func (s *Service) serveChannels(ctx context.Context, chans <-chan ssh.NewChannel, backend *sandboxBackend) {
	var channels sync.WaitGroup
	slots := make(chan struct{}, maximumChannelsPerConnection)
	for newChannel := range chans {
		select {
		case slots <- struct{}{}:
		default:
			s.reject(ctx, newChannel, ssh.ResourceShortage, channelLimitExhausted)
			continue
		}
		channels.Go(func() {
			defer func() { <-slots }()
			s.handleChannel(ctx, newChannel, backend)
		})
	}
	backend.close(ctx)
	channels.Wait()
}

func (s *Service) handshake(
	ctx context.Context,
	conn net.Conn,
) (*ssh.ServerConn, <-chan ssh.NewChannel, <-chan *ssh.Request, accessGrant, error) {
	if err := conn.SetDeadline(time.Now().Add(sshHandshakeTimeout)); err != nil {
		return nil, nil, nil, accessGrant{}, fmt.Errorf("set SSH handshake deadline: %w", err)
	}
	var grant accessGrant
	var authorizationErr error
	config := &ssh.ServerConfig{
		NoClientAuth: true,
		NoClientAuthCallback: func(metadata ssh.ConnMetadata) (*ssh.Permissions, error) {
			authorized, err := s.authorize(ctx, metadata.User())
			if err != nil {
				authorizationErr = err
				return nil, err
			}
			grant = authorized
			return &ssh.Permissions{}, nil
		},
	}
	config.AddHostKey(s.hostSigner)
	serverConn, chans, reqs, err := ssh.NewServerConn(conn, config)
	if err != nil {
		return nil, nil, nil, accessGrant{}, errors.Join(fmt.Errorf("SSH handshake: %w", err), authorizationErr)
	}
	if err := conn.SetDeadline(time.Time{}); err != nil {
		return nil, nil, nil, accessGrant{}, errors.Join(fmt.Errorf("clear SSH handshake deadline: %w", err), serverConn.Close())
	}
	return serverConn, chans, reqs, grant, nil
}

func (s *Service) logRejection(ctx context.Context, err error) {
	if apierror.IsRetryable(err) {
		s.log.WarnContext(ctx, "Rejected SSH connection because its access grant could not be checked", "error", err)
		return
	}
	s.log.DebugContext(ctx, "Rejected SSH connection", "error", err)
}

func (s *Service) authorize(ctx context.Context, token string) (accessGrant, error) {
	resolved, err, _ := s.resolutions.Do(token, func() (any, error) {
		resolveContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), sshAccessTimeout)
		defer cancel()
		return resolveSSHAccess(resolveContext, s.client, token)
	})
	if err != nil {
		return accessGrant{}, fmt.Errorf("validate SSH access grant: %w", err)
	}
	grant, ok := resolved.(accessGrant)
	if !ok {
		return accessGrant{}, errors.New("SSH access grant resolved to an invalid sandbox")
	}
	return grant, nil
}

func (s *Service) watchGrant(ctx context.Context, serverConn *ssh.ServerConn, expiry *time.Timer) {
	ticker := time.NewTicker(grantRecheckInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		grant, err := s.authorize(ctx, serverConn.User())
		if err == nil {
			expiry.Reset(time.Until(grant.expiresAt))
			continue
		}
		if ctx.Err() != nil {
			continue
		}
		if !grantRevoked(err) {
			s.log.DebugContext(ctx, "Could not recheck an SSH access grant", "error", err)
			continue
		}
		s.log.InfoContext(ctx, "Closing an SSH connection whose access grant ended", "error", err)
		s.closeQuietly(ctx, "SSH server connection", serverConn)
		return
	}
}

func (s *Service) rejectGlobalRequests(reqs <-chan *ssh.Request) {
	for req := range reqs {
		if req == nil || !req.WantReply {
			continue
		}
		if err := req.Reply(false, nil); err != nil {
			s.log.Debug("Failed to reply to global SSH request", "requestType", req.Type, "error", err)
		}
	}
}

func (s *Service) handleChannel(ctx context.Context, newChannel ssh.NewChannel, backend *sandboxBackend) {
	sandboxID := backend.sandboxID
	s.log.DebugContext(ctx, "New channel", "channelType", newChannel.ChannelType(), "sandboxID", sandboxID)
	sandboxChannel, sandboxRequests, err := backend.open(ctx, newChannel.ChannelType(), newChannel.ExtraData())
	if err != nil {
		s.log.WarnContext(ctx, "Could not open a sandbox SSH channel", "sandboxID", sandboxID, "error", err)
		if openErr, ok := errors.AsType[*ssh.OpenChannelError](err); ok {
			s.reject(ctx, newChannel, openErr.Reason, openErr.Message)
			return
		}
		s.reject(ctx, newChannel, ssh.ConnectionFailed, err.Error())
		return
	}
	defer s.closeQuietly(ctx, "sandbox SSH channel", sandboxChannel)
	clientChannel, clientRequests, err := newChannel.Accept()
	if err != nil {
		s.log.WarnContext(ctx, "Could not accept client channel", "error", err)
		return
	}
	defer s.closeQuietly(ctx, "client SSH channel", clientChannel)

	clientRequestsDone := make(chan struct{})
	sandboxRequestsDone := make(chan struct{})
	go func() {
		defer close(clientRequestsDone)
		s.forwardRequests(clientRequests, sandboxChannel, clientPeer, sandboxPeer, sandboxID)
	}()
	go func() {
		defer close(sandboxRequestsDone)
		s.forwardRequests(sandboxRequests, clientChannel, sandboxPeer, clientPeer, sandboxID)
	}()
	go func() {
		bytesCopied, err := io.Copy(sandboxChannel, clientChannel)
		if err != nil {
			s.log.DebugContext(ctx, "Client to sandbox copy error", "bytesCopied", bytesCopied, "error", err)
		}
		if err := sandboxChannel.CloseWrite(); err != nil {
			s.log.DebugContext(ctx, "Failed to half-close sandbox SSH channel", "sandboxID", sandboxID, "error", err)
		}
	}()
	bytesCopied, err := io.Copy(clientChannel, sandboxChannel)
	if err != nil {
		s.log.DebugContext(ctx, "Sandbox to client copy error", "bytesCopied", bytesCopied, "error", err)
	}
	if err := clientChannel.CloseWrite(); err != nil {
		s.log.DebugContext(ctx, "Failed to half-close client SSH channel", "sandboxID", sandboxID, "error", err)
	}
	select {
	case <-sandboxRequestsDone:
	case <-clientRequestsDone:
	case <-ctx.Done():
	}
	s.log.DebugContext(ctx, "Channel closed for sandbox", "sandboxID", sandboxID)
}

func (s *Service) reject(ctx context.Context, newChannel ssh.NewChannel, reason ssh.RejectionReason, message string) {
	if err := newChannel.Reject(reason, message); err != nil {
		s.log.DebugContext(ctx, "Failed to reject SSH channel", "channelType", newChannel.ChannelType(), "error", err)
	}
}

func (s *Service) forwardRequests(requests <-chan *ssh.Request, destination ssh.Channel, source, target, sandboxID string) {
	for req := range requests {
		if req == nil {
			return
		}
		s.log.Debug("Channel request", "from", source, "requestType", req.Type, "sandboxID", sandboxID)
		ok, err := destination.SendRequest(req.Type, req.WantReply, req.Payload)
		if !req.WantReply {
			continue
		}
		reply := []byte(nil)
		if err != nil {
			s.log.Warn("Failed to forward channel request", "to", target, "requestType", req.Type, "sandboxID", sandboxID, "error", err)
			ok, reply = false, []byte(err.Error())
		}
		if replyErr := req.Reply(ok, reply); replyErr != nil {
			s.log.Warn("Failed to reply to channel request", "from", source, "error", replyErr)
		}
	}
}

func (s *Service) closeQuietly(ctx context.Context, resource string, closer io.Closer) {
	if err := closer.Close(); err != nil && !errors.Is(err, net.ErrClosed) && !errors.Is(err, io.EOF) {
		s.log.DebugContext(ctx, "Failed to close "+resource, "error", err)
	}
}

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
	sessionChannelType    = "session"
	channelLimitExhausted = "the SSH connection has too many open channels"
)

type channelOpener func(ctx context.Context, channelType string, extraData []byte) (ssh.Channel, <-chan *ssh.Request, error)

func (s *Service) handleConnection(ctx context.Context, conn *clientConnection) {
	defer s.closeQuietly(ctx, "SSH client connection", conn)
	serverConn, chans, reqs, grant, err := s.handshake(ctx, conn)
	if err != nil {
		s.logRejection(ctx, err)
		return
	}
	defer s.closeQuietly(ctx, clientConnectionResource, serverConn)
	expiry := time.AfterFunc(time.Until(grant.expiresAt), func() {
		s.log.InfoContext(ctx, "Closing an SSH connection whose access grant expired", "workloadID", grant.workloadID)
		s.closeQuietly(ctx, clientConnectionResource, serverConn)
	})
	connectionContext, cancel := context.WithCancel(ctx)
	var watcher sync.WaitGroup
	defer func() {
		cancel()
		watcher.Wait()
		expiry.Stop()
	}()
	watcher.Go(func() { s.watchGrant(connectionContext, serverConn, grant.workloadID, expiry) })
	backend := newSandboxBackend(s, grant.workloadID, serverConn)
	backend.work.Go(func() { backend.relayGlobalRequests(connectionContext, reqs) })
	for newChannel := range chans {
		backend.relay(connectionContext, newChannel, backend.open)
	}
	cancel()
	backend.close(ctx)
}

func (s *Service) handshake(
	ctx context.Context,
	conn *clientConnection,
) (*ssh.ServerConn, <-chan ssh.NewChannel, <-chan *ssh.Request, accessGrant, error) {
	if err := conn.SetDeadline(time.Now().Add(sshHandshakeTimeout)); err != nil {
		return nil, nil, nil, accessGrant{}, fmt.Errorf("set SSH handshake deadline: %w", err)
	}
	var grant accessGrant
	var authorizationErr error
	config := &ssh.ServerConfig{
		NoClientAuth: true,
		NoClientAuthCallback: func(metadata ssh.ConnMetadata) (*ssh.Permissions, error) {
			authorized, err := s.authorize(ctx, metadata.User(), conn.workloadID)
			if err == nil {
				err = s.authenticate(conn)
			}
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

func (s *Service) authorize(ctx context.Context, token, workloadID string) (accessGrant, error) {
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
	if grant.workloadID != workloadID {
		return accessGrant{}, errForeignGrant
	}
	return grant, nil
}

func (s *Service) watchGrant(ctx context.Context, serverConn *ssh.ServerConn, workloadID string, expiry *time.Timer) {
	ticker := time.NewTicker(grantRecheckInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		grant, err := s.authorize(ctx, serverConn.User(), workloadID)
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
		s.closeQuietly(ctx, clientConnectionResource, serverConn)
		return
	}
}

func (s *Service) handleChannel(ctx context.Context, newChannel ssh.NewChannel, open channelOpener, workloadID string) {
	s.log.DebugContext(ctx, "New channel", "channelType", newChannel.ChannelType(), "workloadID", workloadID)
	target, targetRequests, err := open(ctx, newChannel.ChannelType(), newChannel.ExtraData())
	if err != nil {
		s.log.WarnContext(ctx, "Could not open the other side of an SSH channel", "workloadID", workloadID, "error", err)
		if openErr, ok := errors.AsType[*ssh.OpenChannelError](err); ok {
			s.reject(ctx, newChannel, openErr.Reason, openErr.Message)
			return
		}
		s.reject(ctx, newChannel, ssh.ConnectionFailed, err.Error())
		return
	}
	defer s.closeQuietly(ctx, "target SSH channel", target)
	source, sourceRequests, err := newChannel.Accept()
	if err != nil {
		s.log.WarnContext(ctx, "Could not accept an SSH channel", "error", err)
		go ssh.DiscardRequests(targetRequests)
		return
	}
	defer s.closeQuietly(ctx, "source SSH channel", source)

	sourceRequestsDone := make(chan struct{})
	inputDone := make(chan struct{})
	targetRequestsDone := make(chan struct{})
	go func() {
		defer close(sourceRequestsDone)
		s.forwardRequests(sourceRequests, target, workloadID)
	}()
	go func() {
		<-sourceRequestsDone
		if newChannel.ChannelType() != sessionChannelType {
			<-inputDone
		}
		s.closeQuietly(ctx, "target SSH channel", target)
	}()
	go func() {
		defer close(targetRequestsDone)
		s.forwardRequests(targetRequests, source, workloadID)
	}()
	go func() {
		defer close(inputDone)
		s.copyStream(ctx, target, source)
		s.closeWrite(ctx, target)
	}()
	var output sync.WaitGroup
	output.Go(func() { s.copyStream(ctx, source.Stderr(), target.Stderr()) })
	s.copyStream(ctx, source, target)
	output.Wait()
	s.closeWrite(ctx, source)
	select {
	case <-targetRequestsDone:
	case <-sourceRequestsDone:
	case <-ctx.Done():
	}
	s.log.DebugContext(ctx, "Channel closed for sandbox", "workloadID", workloadID)
}

func (s *Service) copyStream(ctx context.Context, destination io.Writer, source io.Reader) {
	if copied, err := io.Copy(destination, source); err != nil {
		s.log.DebugContext(ctx, "SSH channel copy ended early", "bytesCopied", copied, "error", err)
	}
}

func (s *Service) closeWrite(ctx context.Context, channel ssh.Channel) {
	if err := channel.CloseWrite(); err != nil && !errors.Is(err, io.EOF) {
		s.log.DebugContext(ctx, "Failed to half-close an SSH channel", "error", err)
	}
}

func (s *Service) reject(ctx context.Context, newChannel ssh.NewChannel, reason ssh.RejectionReason, message string) {
	if err := newChannel.Reject(reason, message); err != nil {
		s.log.DebugContext(ctx, "Failed to reject SSH channel", "channelType", newChannel.ChannelType(), "error", err)
	}
}

func (s *Service) forwardRequests(requests <-chan *ssh.Request, destination ssh.Channel, workloadID string) {
	for req := range requests {
		if req == nil {
			return
		}
		s.log.Debug("Channel request", "requestType", req.Type, "workloadID", workloadID)
		ok, err := destination.SendRequest(req.Type, req.WantReply, req.Payload)
		if !req.WantReply {
			continue
		}
		reply := []byte(nil)
		if err != nil {
			s.log.Warn("Failed to forward channel request", "requestType", req.Type, "workloadID", workloadID, "error", err)
			ok, reply = false, []byte(err.Error())
		}
		if replyErr := req.Reply(ok, reply); replyErr != nil {
			s.log.Warn("Failed to reply to channel request", "requestType", req.Type, "error", replyErr)
		}
	}
}

func (s *Service) closeQuietly(ctx context.Context, resource string, closer io.Closer) {
	if err := closer.Close(); err != nil && !errors.Is(err, net.ErrClosed) && !errors.Is(err, io.EOF) {
		s.log.DebugContext(ctx, "Failed to close "+resource, "error", err)
	}
}

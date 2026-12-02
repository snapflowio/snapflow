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
	"net"
	"net/http"
	"sync"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/common-go/pkg/guestspec"
	"golang.org/x/crypto/ssh"
)

type sandboxBackend struct {
	service   *Service
	sandboxID string
	mu        sync.Mutex
	client    *ssh.Client
	closed    bool
}

var errConnectionClosed = errors.New("the SSH client connection is closed")

func (backend *sandboxBackend) open(ctx context.Context, channelType string, extraData []byte) (ssh.Channel, <-chan *ssh.Request, error) {
	client, err := backend.connect(ctx)
	if err != nil {
		return nil, nil, err
	}
	channel, requests, err := client.OpenChannel(channelType, extraData)
	if err == nil {
		return channel, requests, nil
	}
	if _, rejected := errors.AsType[*ssh.OpenChannelError](err); rejected {
		return nil, nil, err
	}
	backend.discard(ctx, client)
	return nil, nil, fmt.Errorf("open sandbox SSH channel: %w", err)
}

func (backend *sandboxBackend) connect(ctx context.Context) (*ssh.Client, error) {
	backend.mu.Lock()
	defer backend.mu.Unlock()
	if backend.closed {
		return nil, errConnectionClosed
	}
	if backend.client != nil {
		return backend.client, nil
	}
	client, err := backend.service.dialSandbox(ctx, backend.sandboxID)
	if err != nil {
		return nil, err
	}
	backend.client = client
	return client, nil
}

func (backend *sandboxBackend) discard(ctx context.Context, client *ssh.Client) {
	backend.mu.Lock()
	if backend.client == client {
		backend.client = nil
	}
	backend.mu.Unlock()
	backend.service.closeQuietly(ctx, "sandbox SSH connection", client)
}

func (backend *sandboxBackend) close(ctx context.Context) {
	backend.mu.Lock()
	client := backend.client
	backend.client, backend.closed = nil, true
	backend.mu.Unlock()
	if client != nil {
		backend.service.closeQuietly(ctx, "sandbox SSH connection", client)
	}
}

func (s *Service) dialSandbox(ctx context.Context, sandboxID string) (*ssh.Client, error) {
	target, err := s.runtime.GuestServiceTarget(ctx, sandboxID, guestspec.SSHService)
	if err != nil {
		return nil, fmt.Errorf("resolve sandbox SSH service: %w", err)
	}
	if target.DialContext == nil {
		return nil, errors.New("sandbox SSH service has no dial transport")
	}
	if target.Credential == "" {
		return nil, errors.New("sandbox SSH service credential is unavailable")
	}
	clientConfig := &ssh.ClientConfig{
		User:            sshSandboxUser,
		Auth:            []ssh.AuthMethod{ssh.Password(target.Credential)},
		HostKeyCallback: acceptGuestServiceHostKey,
		Timeout:         sshDialTimeout,
	}
	dialContext, cancel := context.WithTimeout(ctx, sshDialTimeout)
	defer cancel()
	connection, err := target.DialContext(dialContext, "tcp", guestspec.SSHService)
	if err != nil {
		return nil, fmt.Errorf("dial sandbox SSH service: %w", err)
	}
	if err := connection.SetDeadline(time.Now().Add(sshDialTimeout)); err != nil {
		return nil, errors.Join(fmt.Errorf("set sandbox SSH handshake deadline: %w", err), connection.Close())
	}
	clientConnection, channels, requests, err := ssh.NewClientConn(connection, guestspec.SSHService, clientConfig)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("handshake with sandbox SSH service: %w", err), connection.Close())
	}
	if err := connection.SetDeadline(time.Time{}); err != nil {
		return nil, errors.Join(fmt.Errorf("clear sandbox SSH deadline: %w", err), clientConnection.Close())
	}
	return ssh.NewClient(clientConnection, channels, requests), nil
}

func grantRevoked(err error) bool {
	if apierror.HasCode(err, sshAccessInvalidCode) {
		return true
	}
	for _, status := range []int{http.StatusForbidden, http.StatusNotFound, http.StatusGone} {
		if apierror.HasStatus(err, status) {
			return true
		}
	}
	return false
}

func acceptGuestServiceHostKey(string, net.Addr, ssh.PublicKey) error {
	return nil
}

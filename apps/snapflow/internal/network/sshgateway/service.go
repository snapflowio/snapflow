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
	"log/slog"
	"net"
	"strings"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"golang.org/x/crypto/ssh"
	"golang.org/x/sync/singleflight"
)

const (
	sshSandboxUser               = "snapflow"
	sshDialTimeout               = 30 * time.Second
	sshAccessTimeout             = 10 * time.Second
	sshHandshakeTimeout          = 30 * time.Second
	maximumWorkloadHandshakes    = 16
	maximumWorkloadConnections   = 32
	maximumChannelsPerConnection = 64
	grantRecheckInterval         = 20 * time.Second
)

var (
	errGatewayClosed   = errors.New("the machine SSH gateway is closed")
	errHandshakeLimit  = errors.New("the workload has too many unauthenticated SSH connections")
	errConnectionLimit = errors.New("the workload has too many SSH connections")
	errForeignGrant    = errors.New("the SSH access grant belongs to another workload")
)

type Runtime interface {
	GuestServiceTarget(context.Context, string, string) (microvm.ProxyTarget, error)
}

type Service struct {
	log         *slog.Logger
	runtime     Runtime
	client      *control.Client
	hostSigner  ssh.Signer
	hostKey     string
	resolutions singleflight.Group
	serving     sync.WaitGroup
	mu          sync.Mutex
	connections map[*clientConnection]struct{}
	closed      bool
}

type clientConnection struct {
	net.Conn
	workloadID    string
	authenticated bool
}

func New(hostKeyFile string, runtime Runtime, client *control.Client) (*Service, error) {
	hostKey, err := loadOrCreateHostKey(hostKeyFile)
	if err != nil {
		return nil, err
	}
	return &Service{
		log:         slog.Default().With(slog.String("component", "ssh_relay_service")),
		runtime:     runtime,
		client:      client,
		hostSigner:  hostKey,
		hostKey:     strings.TrimSpace(string(ssh.MarshalAuthorizedKey(hostKey.PublicKey()))),
		connections: make(map[*clientConnection]struct{}),
	}, nil
}

func (s *Service) PublicHostKey() string {
	return s.hostKey
}

func (s *Service) DialSSHGateway(ctx context.Context, workloadID string) (net.Conn, error) {
	client, server := net.Pipe()
	connection := &clientConnection{Conn: server, workloadID: workloadID}
	if err := s.admit(connection); err != nil {
		return nil, errors.Join(err, client.Close(), server.Close())
	}
	go func() {
		defer s.release(connection)
		s.handleConnection(context.WithoutCancel(ctx), connection)
	}()
	return client, nil
}

func (s *Service) Run(ctx context.Context) error {
	<-ctx.Done()
	return s.Close()
}

func (s *Service) Close() error {
	s.mu.Lock()
	s.closed = true
	var failures []error
	for connection := range s.connections {
		if err := connection.Close(); err != nil {
			failures = append(failures, fmt.Errorf("close SSH connection: %w", err))
		}
	}
	s.mu.Unlock()
	s.serving.Wait()
	return errors.Join(failures...)
}

func (s *Service) admit(connection *clientConnection) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.closed {
		return errGatewayClosed
	}
	if s.count(connection.workloadID, false) >= maximumWorkloadHandshakes {
		return errHandshakeLimit
	}
	s.connections[connection] = struct{}{}
	s.serving.Add(1)
	return nil
}

func (s *Service) authenticate(connection *clientConnection) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.count(connection.workloadID, true) >= maximumWorkloadConnections {
		return errConnectionLimit
	}
	connection.authenticated = true
	return nil
}

func (s *Service) release(connection *clientConnection) {
	s.mu.Lock()
	delete(s.connections, connection)
	s.mu.Unlock()
	s.serving.Done()
}

func (s *Service) count(workloadID string, authenticated bool) int {
	count := 0
	for connection := range s.connections {
		if connection.workloadID == workloadID && connection.authenticated == authenticated {
			count++
		}
	}
	return count
}

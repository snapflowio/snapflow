// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package usernet

import (
	"context"
	"errors"
	"io"
	"net"
	"net/netip"
	"time"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"gvisor.dev/gvisor/pkg/tcpip/adapters/gonet"
	"gvisor.dev/gvisor/pkg/tcpip/transport/tcp"
	"gvisor.dev/gvisor/pkg/waiter"
)

const (
	remoteDialTimeout  = 30 * time.Second
	ipv4TCPNetwork     = "tcp4"
	loopbackAddress    = "127.0.0.1"
	abortLingerSeconds = 0
)

var errHalfClose = errors.New("the connection cannot be closed in one direction")

type halfCloser interface {
	net.Conn
	CloseWrite() error
}

type guestConnection struct {
	*gonet.TCPConn
	abort func() error
}

func (t *tcpStack) accept(request *tcp.ForwarderRequest) {
	id := request.ID()
	current := t.sandbox.pendingConnection(flowKey{
		protocol: netpolicy.ProtocolTCP, guestPort: id.RemotePort,
		remote: netip.AddrPortFrom(netip.AddrFrom4(id.LocalAddress.As4()), id.LocalPort),
	})
	if current == nil {
		request.Complete(true)
		return
	}
	logger := t.sandbox.logger.With("destination", current.key.remote.String())
	remote, err := t.sandbox.dialRemote(current)
	if err != nil {
		logger.Debug("a sandbox connection did not reach its destination", "error", err)
		request.Complete(!isTimeout(err))
		return
	}
	var queue waiter.Queue
	endpoint, failure := request.CreateEndpoint(&queue)
	if failure != nil {
		request.Complete(true)
		logger.Debug("could not accept a sandbox connection", "error", errors.Join(errors.New(failure.String()), remote.Close()))
		return
	}
	request.Complete(false)
	guest := guestConnection{TCPConn: gonet.NewTCPConn(&queue, endpoint), abort: func() error {
		endpoint.Abort()
		return nil
	}}
	t.sandbox.beginServing(current)
	defer t.sandbox.endServing(current)
	if err := relay(current.context, guest, remote, remote); err != nil {
		logger.Debug("a sandbox connection ended with an error", "error", err)
	}
}

func (s *Sandbox) pendingConnection(key flowKey) *flow {
	s.mu.Lock()
	defer s.mu.Unlock()
	current := s.flows[key]
	if current == nil || current.closed || current.served {
		return nil
	}
	return current
}

func (s *Sandbox) beginServing(current *flow) {
	s.mu.Lock()
	defer s.mu.Unlock()
	current.served = true
}

func (s *Sandbox) endServing(current *flow) {
	s.mu.Lock()
	defer s.mu.Unlock()
	current.served, current.closed, current.seenAt = false, true, time.Now()
}

func (s *Sandbox) dialRemote(current *flow) (halfCloser, error) {
	ctx, cancel := context.WithTimeout(current.context, remoteDialTimeout)
	defer cancel()
	if current.kind == flowResolver {
		return s.dialResolver(ctx, tcpNetwork)
	}
	destination := current.key.remote
	if current.kind == flowService {
		destination = netip.AddrPortFrom(netip.MustParseAddr(loopbackAddress), destination.Port())
	}
	dialed, err := (&net.Dialer{}).DialContext(ctx, ipv4TCPNetwork, destination.String())
	if err != nil {
		return nil, err
	}
	return requireHalfCloser(dialed)
}

func requireHalfCloser(dialed net.Conn) (halfCloser, error) {
	connection, ok := dialed.(halfCloser)
	if !ok {
		return nil, errors.Join(errHalfClose, dialed.Close())
	}
	return connection, nil
}

func relay(ctx context.Context, guest guestConnection, remote halfCloser, fromRemote io.Reader) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	aborted := make(chan error, 1)
	stop := context.AfterFunc(ctx, func() { aborted <- errors.Join(closedIsFine(guest.abort()), abortRemote(remote)) })
	sent := make(chan error, 1)
	go func() { sent <- pipe(remote, guest, cancel) }()
	failure := pipe(guest, fromRemote, cancel)
	failure = errors.Join(failure, <-sent)
	if stop() {
		return errors.Join(failure, closeIgnoringClosed(guest), closeIgnoringClosed(remote))
	}
	return errors.Join(failure, <-aborted)
}

func pipe(destination halfCloser, source io.Reader, abort context.CancelFunc) error {
	_, err := io.Copy(destination, source)
	if err == nil {
		err = destination.CloseWrite()
	}
	if err != nil {
		abort()
	}
	return err
}

func abortRemote(remote net.Conn) error {
	var failure error
	if lingering, ok := remote.(*net.TCPConn); ok {
		failure = closedIsFine(lingering.SetLinger(abortLingerSeconds))
	}
	return errors.Join(failure, closeIgnoringClosed(remote))
}

func closedIsFine(err error) error {
	if errors.Is(err, net.ErrClosed) {
		return nil
	}
	return err
}

func isTimeout(err error) bool {
	var failure net.Error
	return errors.As(err, &failure) && failure.Timeout()
}

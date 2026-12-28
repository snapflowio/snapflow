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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/vm_windows.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"

	"github.com/Microsoft/go-winio"
)

type guestDial struct {
	connection *winio.HvsockConn
	err        error
}

func (m *Machine) Dial(ctx context.Context, port uint32) (net.Conn, error) {
	select {
	case <-m.readiness.announced:
	case <-m.Exited():
		return nil, fmt.Errorf("dial guest vsock port %d: %w", port, errMachineExited)
	case <-ctx.Done():
		return nil, fmt.Errorf("wait for the guest to accept connections: %w", context.Cause(ctx))
	}
	dialed := make(chan guestDial, 1)
	go func() {
		connection, err := winio.Dial(ctx, m.address(port))
		dialed <- guestDial{connection: connection, err: err}
	}()
	select {
	case attempt := <-dialed:
		if attempt.err != nil {
			return nil, fmt.Errorf("dial guest vsock port %d: %w", port, attempt.err)
		}
		return attempt.connection, nil
	case <-ctx.Done():
		return nil, fmt.Errorf("dial guest vsock port %d: %w", port, context.Cause(ctx))
	}
}

func (m *Machine) Listen(port uint32) (net.Listener, error) {
	listener, err := winio.ListenHvsock(m.address(port))
	if err != nil {
		return nil, fmt.Errorf("listen on host vsock port %d: %w", port, err)
	}
	return guestListener{Listener: listener}, nil
}

func (m *Machine) address(port uint32) *winio.HvsockAddr {
	return &winio.HvsockAddr{VMID: m.runtimeID, ServiceID: winio.VsockServiceID(port)}
}

type guestListener struct {
	net.Listener
}

func (l guestListener) Accept() (net.Conn, error) {
	connection, err := l.Listener.Accept()
	if errors.Is(err, os.ErrClosed) {
		return nil, fmt.Errorf("%w: %w", net.ErrClosed, err)
	}
	return connection, err
}

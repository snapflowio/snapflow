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

//go:build windows

package network

import (
	"context"
	"errors"
	"fmt"
	"net"
	"time"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/network/nethost"
	"github.com/snapflowio/microvm-go/internal/network/usernet"
)

const (
	processCallTimeout  = 10 * time.Second
	processStopTimeout  = 10 * time.Second
	processRestartDelay = time.Second
	unixNetwork         = "unix"
)

var errProcessStopped = errors.New("the network process is not running; sandbox networking stays off until it restarts")

func (m *Manager) client() (*usernet.Client, error) {
	m.processMu.Lock()
	defer m.processMu.Unlock()
	if m.process == nil {
		return nil, errProcessStopped
	}
	return m.process.Client(), nil
}

func (m *Manager) prepareMachine(ctx context.Context, force bool) error {
	if err := m.ensureProcess(ctx); err != nil {
		return err
	}
	return m.ensureMachine(ctx, force)
}

func (m *Manager) ensureProcess(ctx context.Context) error {
	m.processMu.Lock()
	defer m.processMu.Unlock()
	if m.process != nil {
		return nil
	}
	process, err := nethost.Start(ctx, m.config.StateDirectory)
	if err != nil {
		return fmt.Errorf("start the sandbox network process: %w", err)
	}
	m.mu.Lock()
	clear(m.resolved)
	traffic := m.traffic
	m.markUnenforcedLocked()
	m.mu.Unlock()
	if err := process.Client().LimitUpload(ctx, machineUpload(traffic)); err != nil {
		return errors.Join(fmt.Errorf("cap the machine upload: %w", err), process.Stop(ctx))
	}
	m.process = process
	go m.watchProcess(process)
	return nil
}

func (m *Manager) watchProcess(process *nethost.Process) {
	<-process.Exited()
	m.processMu.Lock()
	expected := m.process != process
	if !expected {
		m.process = nil
	}
	m.processMu.Unlock()
	if expected {
		return
	}
	m.config.Logger.Error("the sandbox network process stopped; restarting it", "error", process.Failure())
	m.signalLost()
}

func (m *Manager) signalLost() {
	select {
	case m.lost <- struct{}{}:
	default:
	}
}

func (m *Manager) superviseProcess(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		case <-m.lost:
		}
		if err := errors.Join(m.prepareMachine(ctx, true), m.reapplyBindings(ctx)); err != nil {
			m.config.Logger.ErrorContext(ctx, "could not restore sandbox networking; retrying", "error", err)
			m.signalLost()
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(processRestartDelay):
		}
	}
}

func (m *Manager) stopProcess(ctx context.Context) {
	m.processMu.Lock()
	process := m.process
	m.process = nil
	m.processMu.Unlock()
	if process == nil {
		return
	}
	ctx, cancel := context.WithTimeout(ctx, processStopTimeout)
	defer cancel()
	if err := process.Stop(ctx); err != nil {
		m.config.Logger.WarnContext(ctx, "the sandbox network process stopped with an error", "error", err)
	}
}

func (m *Manager) resolverServers(ctx context.Context) ([]*dns.Server, error) {
	socket := nethost.Sockets(m.config.StateDirectory).Resolver
	if err := fileio.Remove(socket, "stale sandbox DNS socket"); err != nil {
		return nil, err
	}
	listener, err := (&net.ListenConfig{}).Listen(ctx, unixNetwork, socket)
	if err != nil {
		return nil, fmt.Errorf("listen for sandbox DNS: %w", err)
	}
	return []*dns.Server{{Listener: usernet.ResolverListener{Listener: listener}}}, nil
}

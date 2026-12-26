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

package hcs

import (
	"errors"
	"fmt"
	"net"

	"github.com/snapflowio/microvm-go/internal/guest/net"
)

var errMachineExited = errors.New("the virtual machine exited")

type readiness struct {
	listener  net.Listener
	announced chan struct{}
}

func (m *Machine) awaitReadiness() (*readiness, error) {
	listener, err := m.Listen(guestnet.ReadyPort)
	if err != nil {
		return nil, err
	}
	waiting := &readiness{listener: listener, announced: make(chan struct{})}
	go func() {
		connection, err := listener.Accept()
		if err != nil {
			if !errors.Is(err, net.ErrClosed) {
				m.logger.Error("the guest could not announce its readiness", "vm_id", m.ID(), "error", err)
			}
			return
		}
		close(waiting.announced)
		if err := errors.Join(connection.Close(), waiting.close()); err != nil {
			m.logger.Warn("could not close the guest readiness socket", "vm_id", m.ID(), "error", err)
		}
	}()
	return waiting, nil
}

func (r *readiness) close() error {
	if err := r.listener.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		return fmt.Errorf("close the guest readiness socket: %w", err)
	}
	return nil
}

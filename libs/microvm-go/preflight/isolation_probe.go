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
package preflight

import (
	"context"
	"errors"
	"fmt"
	"net"
	"strconv"
	"sync/atomic"
	"time"

	"github.com/snapflowio/microvm-go"
)

const (
	probeInstancePrefix     = "5afe0000-0000-4000-8000-"
	firstProbeInstance      = probeInstancePrefix + "00000000000a"
	secondProbeInstance     = probeInstancePrefix + "00000000000b"
	firstProbeEnvironment   = probeInstancePrefix + "0000000000ea"
	secondProbeEnvironment  = probeInstancePrefix + "0000000000eb"
	probeNamespacePrefix    = "sfprobe-sandbox-"
	probeInternetTarget     = "1.1.1.1:80"
	probeListenAddress      = "0.0.0.0:0"
	probeSpoofedIP          = "10.0.0.5"
	probeDialTimeout        = 3 * time.Second
	tcpNetwork              = "tcp"
	operationProbeIsolation = "probe isolation"
)

type cleanupStack []func() error

func (stack *cleanupStack) push(step func() error) { *stack = append(*stack, step) }

func (stack cleanupStack) run() error {
	failures := make([]error, 0, len(stack))
	for index := len(stack) - 1; index >= 0; index-- {
		failures = append(failures, stack[index]())
	}
	return errors.Join(failures...)
}

type environmentStage struct {
	boundary     string
	environments []microvm.Environment
	reachable    bool
}

func environmentStages() []environmentStage {
	first := microvm.EnvironmentMember{InstanceID: firstProbeInstance}
	second := microvm.EnvironmentMember{InstanceID: secondProbeInstance}
	return []environmentStage{
		{boundary: BoundaryOtherEnvironment, environments: []microvm.Environment{
			{ID: firstProbeEnvironment, Members: []microvm.EnvironmentMember{first}},
			{ID: secondProbeEnvironment, Members: []microvm.EnvironmentMember{second}},
		}},
		{boundary: BoundaryEnvironment, reachable: true, environments: []microvm.Environment{
			{ID: firstProbeEnvironment, Members: []microvm.EnvironmentMember{first, second}},
		}},
		{boundary: BoundaryDetached, environments: []microvm.Environment{
			{ID: firstProbeEnvironment, Members: []microvm.EnvironmentMember{first}},
		}},
	}
}

func probeBoundary(ctx context.Context, guest probeGuest, boundary, source, target string, reachable bool) IsolationOutcome {
	outcome := IsolationOutcome{Boundary: boundary, Target: target, Reachable: reachable}
	err := dialFrom(ctx, guest, source, target)
	switch {
	case reachable && err != nil:
		outcome.Err = fmt.Errorf("guest could not reach %s: %w", target, err)
	case !reachable && err == nil:
		outcome.Err = fmt.Errorf("guest reached %s, which its network must block", target)
	}
	return outcome
}

type probeListener struct {
	listener net.Listener
	done     chan struct{}
	closing  atomic.Bool
	err      error
}

func serveProbeListener(cleanup *cleanupStack, listener net.Listener) (int, error) {
	accepting := &probeListener{listener: listener, done: make(chan struct{})}
	go accepting.serve()
	cleanup.push(accepting.close)
	address, ok := listener.Addr().(*net.TCPAddr)
	if !ok {
		return 0, fmt.Errorf("probe listener has unexpected address %s", listener.Addr())
	}
	return address.Port, nil
}

func (accepting *probeListener) serve() {
	defer close(accepting.done)
	for {
		connection, err := accepting.listener.Accept()
		if err != nil {
			if !accepting.closing.Load() {
				accepting.err = errors.Join(accepting.err, fmt.Errorf("accept a probe connection: %w", err))
			}
			return
		}
		if closeErr := connection.Close(); closeErr != nil {
			accepting.err = errors.Join(accepting.err, fmt.Errorf("close accepted probe connection: %w", closeErr))
		}
	}
}

func (accepting *probeListener) close() error {
	accepting.closing.Store(true)
	err := accepting.listener.Close()
	<-accepting.done
	if err != nil {
		err = fmt.Errorf("close probe listener: %w", err)
	}
	return errors.Join(err, accepting.err)
}

func listenOnMachine(ctx context.Context, cleanup *cleanupStack) (int, error) {
	var config net.ListenConfig
	listener, err := config.Listen(ctx, tcpNetwork, probeListenAddress)
	if err != nil {
		return 0, fmt.Errorf("start probe listener: %w", err)
	}
	return serveProbeListener(cleanup, listener)
}

func joinPort(address string, port int) string { return net.JoinHostPort(address, strconv.Itoa(port)) }

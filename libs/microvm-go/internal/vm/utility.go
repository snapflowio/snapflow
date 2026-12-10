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

package vm

import (
	"context"
	"errors"
	"fmt"
	"net"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/guestconfig"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	UtilityVCPUs     = 1
	UtilityMemoryGiB = 1
)

type UtilitySpec struct {
	Spec
	InitMode string
}

func WriteUtilityConfig(spec UtilitySpec) error {
	if err := guestconfig.WriteDrive(spec.ConfigDisk, guestconfig.Boot{
		InitMode:  spec.InitMode,
		Hostname:  Hostname(spec.ID),
		MachineID: MachineID(spec.ID),
	}); err != nil {
		return fmt.Errorf("create utility VM config drive: %w", err)
	}
	return nil
}

func (l *Launcher) StartUtility(ctx context.Context, spec Spec) (cloudhypervisor.Process, error) {
	process, err := l.Start(ctx, spec, Assets{})
	if err != nil {
		return cloudhypervisor.Process{}, l.VM(spec).WithGuestConsole(ctx, fmt.Errorf("start utility VM: %w", err))
	}
	if err := cloudhypervisor.WritePID(l.paths.InstancePID(spec.ID), process); err != nil {
		return cloudhypervisor.Process{}, errors.Join(
			fmt.Errorf("persist utility VM VMM PID: %w", err),
			l.Terminate(context.WithoutCancel(ctx), process),
		)
	}
	return process, nil
}

func (v *VM) Discard(ctx context.Context) error {
	if process := v.Process(ctx); process.Running() {
		if err := v.launcher.Terminate(ctx, process); err != nil {
			return fmt.Errorf("terminate utility VM VMM: %w", err)
		}
	}
	v.removeProcessArtifacts(ctx)
	return nil
}

func (v *VM) Dial(ctx context.Context, port int) (net.Conn, error) {
	readinessCtx, cancel := context.WithTimeout(ctx, guestReadinessTimeout)
	defer cancel()
	var conn net.Conn
	err := v.Process(readinessCtx).RetryWhileRunning(
		readinessCtx,
		func() error {
			var dialErr error
			conn, dialErr = vmsocket.DialVSock(readinessCtx, v.spec.VsockSocket, port)
			return dialErr
		},
		retryableGuestError,
	)
	if err != nil {
		return nil, v.WithGuestConsole(ctx, fmt.Errorf("wait for the utility VM: %w", err))
	}
	return conn, nil
}

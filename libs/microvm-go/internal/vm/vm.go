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
	"fmt"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

type VM struct {
	launcher *Launcher
	spec     vmspec.Spec
}

func (l *Launcher) Terminate(ctx context.Context, process vmm.Process) error {
	return vmm.Terminate(ctx, l.logger, process, vmm.TerminationGracePeriod)
}

func (v *VM) Stop(ctx context.Context, request microvm.StopRequest) error {
	process := v.Process(ctx)
	if !request.Force {
		if shutdownErr := v.launcher.backend.Monitor(v.spec.SocketPath).Shutdown(ctx); shutdownErr != nil {
			v.launcher.logger.DebugContext(ctx, "VMM shutdown was unavailable; terminating the VMM process", "instance_id", v.spec.ID, "error", shutdownErr)
		}
	}
	if err := vmm.Terminate(ctx, v.launcher.logger, process, vmm.TerminationGracePeriod); err != nil {
		return fmt.Errorf("terminate microvm process: %w", err)
	}
	v.removeProcessArtifacts(ctx)
	return nil
}

func (v *VM) Running(ctx context.Context) bool {
	return v.Process(ctx).Running()
}

func (v *VM) Process(ctx context.Context) vmm.Process {
	pidPath := v.launcher.paths.InstancePID(v.spec.ID)
	if process, err := vmm.ReadPID(pidPath); err == nil {
		return process
	}
	if v.spec.SocketPath == "" || !vmm.IsSocketInUse(ctx, v.spec.SocketPath) {
		return vmm.Process{}
	}
	process, err := vmm.ResolveProcess(ctx, v.spec.SocketPath, v.spec.ID)
	if err != nil {
		return vmm.Process{}
	}
	if err := vmm.WritePID(pidPath, process); err != nil {
		v.launcher.logger.Warn("could not repair runtime PID record", "instance_id", v.spec.ID, "pid", process.PID, "error", err)
	}
	return process
}

func (v *VM) Kill(ctx context.Context, process vmm.Process) error {
	if err := vmm.Kill(ctx, v.launcher.logger, process); err != nil {
		return fmt.Errorf("kill microvm process: %w", err)
	}
	v.removeProcessArtifacts(ctx)
	return nil
}

func (v *VM) removeProcessArtifacts(ctx context.Context) {
	for description, path := range map[string]string{
		"PID record": v.launcher.paths.InstancePID(v.spec.ID),
		"VMM socket": v.spec.SocketPath,
		"vsock":      v.spec.VsockSocket,
	} {
		if err := removeSocketPath(path); err != nil {
			v.launcher.logger.WarnContext(ctx, "could not remove stopped instance process artifact", "instance_id", v.spec.ID, "artifact", description, "path", path, "error", err)
		}
	}
}

func removeSocketPath(path string) error {
	if strings.TrimSpace(path) == "" {
		return nil
	}
	return fileio.Remove(path, "runtime socket")
}

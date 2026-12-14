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

package snapshots

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) PrepareRestoreSockets(ctx context.Context, spec cloudhypervisor.Config) error {
	if process, err := cloudhypervisor.ReadPID(m.paths.InstancePID(spec.ID)); err == nil {
		return RestoreFailure(
			microvm.CodeRestoreResourceBusy,
			fmt.Errorf("runtime %s still has VMM process %d", spec.ID, process.PID),
		)
	}
	if process, err := cloudhypervisor.ResolveProcess(ctx, spec.SocketPath, spec.ID); err == nil && process.Running() {
		return RestoreFailure(
			microvm.CodeRestoreResourceBusy,
			fmt.Errorf("runtime %s API socket is still assigned to VMM process %d", spec.ID, process.PID),
		)
	}
	for _, socket := range []struct {
		name string
		path string
	}{
		{name: "API", path: spec.SocketPath},
		{name: "vsock", path: spec.VsockSocket},
	} {
		if err := RemoveStaleSocket(ctx, socket.path, spec.ID); err != nil {
			return fmt.Errorf("prepare %s socket: %w", socket.name, err)
		}
	}
	pidPath := m.paths.InstancePID(spec.ID)
	if err := fileio.Remove(pidPath, "stale VMM PID record"); err != nil {
		return RestoreFailure(microvm.CodeRestoreCleanupIncomplete, err)
	}
	return nil
}

func RemoveStaleSocket(ctx context.Context, path, instanceID string) error {
	err := cloudhypervisor.RemoveStaleSocket(ctx, path, instanceID)
	if errors.Is(err, cloudhypervisor.ErrSocketBusy) {
		return RestoreFailure(microvm.CodeRestoreResourceBusy, err)
	}
	return RestoreFailure(microvm.CodeRestoreCleanupIncomplete, err)
}

func (m *Manager) CleanupFailedRestore(ctx context.Context, metadata *instancestore.Record, process cloudhypervisor.Process) error {
	if metadata == nil {
		return RestoreFailure(microvm.CodeRestoreCleanupIncomplete, errors.New("runtime metadata is required"))
	}
	var cleanupErrors []error
	if err := cloudhypervisor.Terminate(ctx, m.logger, process, cloudhypervisor.TerminationGracePeriod); err != nil {
		cleanupErrors = append(cleanupErrors, fmt.Errorf("terminate failed restore VMM: %w", err))
	}
	for _, artifact := range []struct {
		name string
		path string
	}{
		{name: "API socket", path: metadata.SocketPath},
		{name: "vsock socket", path: metadata.VsockSocket},
	} {
		if err := RemoveStaleSocket(ctx, artifact.path, metadata.ID); err != nil {
			cleanupErrors = append(cleanupErrors, fmt.Errorf("remove failed restore %s: %w", artifact.name, err))
		}
	}
	pidPath := m.paths.InstancePID(metadata.ID)
	if err := fileio.Remove(pidPath, "failed restore PID record"); err != nil {
		cleanupErrors = append(cleanupErrors, err)
	}
	if err := errors.Join(cleanupErrors...); err != nil {
		return RestoreFailure(microvm.CodeRestoreCleanupIncomplete, err)
	}
	return nil
}

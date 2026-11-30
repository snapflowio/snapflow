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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/imagecache"
	"github.com/snapflowio/microvm-go/internal/configdrive"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/internal/vsock"
	"github.com/snapflowio/microvm-go/types"
)

const (
	utilityVMVCPUs     = 1
	utilityVMMemoryGiB = 1
)

type utilityVMSpec struct {
	diskGiB int64
	prepare func(id string) (state.InstanceMetadata, error)
	use     func(metadata state.InstanceMetadata) error
}

func isUtilityVM(metadata state.InstanceMetadata) bool {
	return isImageExporter(metadata) || isFilesystemMaintainer(metadata)
}

func isInternalVM(metadata state.InstanceMetadata) bool {
	return isInternalBuilder(metadata) || isUtilityVM(metadata)
}

func (b *Backend) runUtilityVM(ctx context.Context, spec utilityVMSpec) (returnErr error) {
	id := uuid.NewString()
	guard, err := b.lifecycle.Lock(ctx, id)
	if err != nil {
		return fmt.Errorf("acquire utility VM lifecycle lock: %w", err)
	}
	defer guard.Release()
	reservation, err := b.reserveResources(ctx, id, requestedResources(utilityVMVCPUs, utilityVMMemoryGiB, spec.diskGiB, 0))
	if err != nil {
		return err
	}
	defer reservation.Finish()
	defer func() {
		returnErr = errors.Join(returnErr, b.discardUtilityVM(context.WithoutCancel(ctx), id))
	}()
	if err := os.MkdirAll(b.paths.InstanceLogsDir(id), filemode.SharedDirectory); err != nil {
		return fmt.Errorf("create utility VM logs directory: %w", err)
	}
	metadata, err := spec.prepare(id)
	if err != nil {
		return err
	}
	metadata, err = b.launchUtilityVM(ctx, metadata)
	reservation.Finish()
	if err != nil {
		return err
	}
	return spec.use(metadata)
}

func (b *Backend) newUtilityMetadata(ctx context.Context, id string, request types.CreateRequest, hv hypervisor.Hypervisor) (state.InstanceMetadata, error) {
	platform, err := imagecache.ResolvePlatform(request.Platform)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	request.ID = id
	request.CPUQuota = utilityVMVCPUs
	request.MemoryQuota = utilityVMMemoryGiB
	metadata := state.NewInstanceMetadata(request, hv, platform)
	if err := initializeInstanceIdentity(&metadata); err != nil {
		return state.InstanceMetadata{}, err
	}
	metadata.ConfigDisk = b.paths.InstanceConfigDisk(id)
	metadata.SocketPath, metadata.VsockSocket = b.runtimeSocketPaths(id, metadata.Hypervisor)
	metadata.VsockCID = vsock.GuestCID
	metadata.HypervisorBin, err = b.hypervisorBinary(ctx, metadata.Hypervisor)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	return metadata, nil
}

func (b *Backend) writeUtilityConfig(metadata state.InstanceMetadata, initMode string) error {
	if err := configdrive.Write(metadata.ConfigDisk, configdrive.Config{
		InitMode:  initMode,
		Hostname:  instanceHostname(metadata.ID),
		MachineID: instanceMachineID(metadata.ID),
	}); err != nil {
		return fmt.Errorf("create utility VM config drive: %w", err)
	}
	return b.writeInstance(metadata)
}

func (b *Backend) launchUtilityVM(ctx context.Context, metadata state.InstanceMetadata) (state.InstanceMetadata, error) {
	process, err := b.startVMWithAssets(ctx, metadata, bootAssets{})
	if err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("start utility VM: %w%s", err, b.guestConsoleExcerpt(metadata.ID))
	}
	metadata.PID = process.PID
	now := time.Now().UTC()
	metadata.StartedAt = &now
	if err := hypervisor.WritePID(b.paths.InstancePID(metadata.ID), process); err != nil {
		return state.InstanceMetadata{}, errors.Join(
			fmt.Errorf("persist utility VM VMM PID: %w", err),
			b.terminateVMM(metadata, process),
		)
	}
	if err := b.persistRuntimeState(&metadata, types.RuntimeStateStarted); err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("persist utility VM runtime metadata: %w", err)
	}
	return metadata, nil
}

func (b *Backend) dialUtilityVM(ctx context.Context, metadata state.InstanceMetadata, port int) (net.Conn, error) {
	readinessCtx, cancel := context.WithTimeout(ctx, guestReadinessTimeout)
	defer cancel()
	var conn net.Conn
	err := retryGuestOperation(
		readinessCtx,
		func() error {
			var dialErr error
			conn, dialErr = vsock.DialContext(readinessCtx, metadata.VsockSocket, port)
			return dialErr
		},
		func(error) bool { return b.processRunning(readinessCtx, metadata) },
	)
	if err != nil {
		return nil, fmt.Errorf("wait for the utility VM: %w%s", err, b.guestConsoleExcerpt(metadata.ID))
	}
	return conn, nil
}

func (b *Backend) discardUtilityVM(ctx context.Context, id string) error {
	metadata, err := state.ReadInstanceMetadata(b.paths, id)
	if errors.Is(err, os.ErrNotExist) {
		return b.removeInstanceStateDirectories(id)
	}
	if err != nil {
		return err
	}
	if process := b.runningProcess(ctx, metadata); process.Running() {
		if err := hypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
			return fmt.Errorf("terminate utility VM VMM: %w", err)
		}
	}
	b.removeProcessArtifacts(ctx, metadata)
	if err := b.removeInstanceStateDirectories(id); err != nil {
		return fmt.Errorf("remove utility VM state: %w", err)
	}
	return nil
}

func (b *Backend) utilityHypervisor(ctx context.Context) (hypervisor.Hypervisor, error) {
	var unavailable []error
	for _, candidate := range hypervisor.SupportedHypervisors() {
		if _, found := b.hypervisors[candidate]; !found {
			continue
		}
		if _, err := b.hypervisorBinary(ctx, candidate); err != nil {
			unavailable = append(unavailable, err)
			continue
		}
		return candidate, nil
	}
	return "", fmt.Errorf("no hypervisor is available for utility VMs: %w", errors.Join(unavailable...))
}

func configDevicePath(metadata state.InstanceMetadata) string {
	if isFilesystemMaintainer(metadata) {
		return configdrive.MaintenanceDevice
	}
	return configdrive.InstanceDevice
}

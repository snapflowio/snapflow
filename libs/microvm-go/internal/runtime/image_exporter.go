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
	"io"
	"math"
	"net"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/imagecache"
	"github.com/snapflowio/microvm-go/internal/configdrive"
	"github.com/snapflowio/microvm-go/internal/diskusage"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/forkvm"
	"github.com/snapflowio/microvm-go/internal/rootfsexport"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/internal/vsock"
	"github.com/snapflowio/microvm-go/types"
)

const (
	imageExporterVCPUs      = 1
	imageExporterMemoryGiB  = 1
	imageExportDiskMargin   = bytesPerGiB
	imageExportMinimumLimit = bytesPerGiB
)

func isImageExporter(metadata state.InstanceMetadata) bool {
	return metadata.ImageExportSource != ""
}

func isInternalVM(metadata state.InstanceMetadata) bool {
	return isInternalBuilder(metadata) || isImageExporter(metadata)
}

func (b *Backend) archiveRootfsInVM(ctx context.Context, source state.InstanceMetadata, destination io.Writer) (returnErr error) {
	id := uuid.NewString()
	guard, err := b.lifecycle.Lock(ctx, id)
	if err != nil {
		return fmt.Errorf("acquire image exporter lifecycle lock: %w", err)
	}
	defer guard.Release()
	reservation, err := b.reserveResources(ctx, id, requestedResources(imageExporterVCPUs, imageExporterMemoryGiB, 0, 0))
	if err != nil {
		return err
	}
	defer reservation.Finish()
	defer func() {
		returnErr = errors.Join(returnErr, b.discardImageExporter(context.WithoutCancel(ctx), id))
	}()
	metadata, err := b.launchImageExporter(ctx, id, source)
	reservation.Finish()
	if err != nil {
		return err
	}
	conn, err := b.dialImageExporter(ctx, metadata)
	if err != nil {
		return err
	}
	limit, err := b.imageExportLimit()
	if err != nil {
		return errors.Join(err, conn.Close())
	}
	receiveErr := rootfsexport.Receive(ctx, conn, destination, limit)
	if err := errors.Join(receiveErr, conn.Close()); err != nil {
		return fmt.Errorf("receive root filesystem from the image exporter: %w%s", err, b.guestConsoleExcerpt(id))
	}
	return nil
}

func (b *Backend) imageExportLimit() (int64, error) {
	available, err := diskusage.Available(b.paths.SystemBuildsDir())
	if err != nil {
		return 0, fmt.Errorf("measure free disk for the image export: %w", err)
	}
	free := int64(min(available, uint64(math.MaxInt64)))
	return max(free-imageExportDiskMargin, imageExportMinimumLimit), nil
}

func (b *Backend) launchImageExporter(ctx context.Context, id string, source state.InstanceMetadata) (state.InstanceMetadata, error) {
	metadata, err := b.prepareImageExporter(ctx, id, source)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	process, err := b.startVMWithAssets(ctx, metadata, bootAssets{})
	if err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("start image exporter: %w%s", err, b.guestConsoleExcerpt(id))
	}
	metadata.PID = process.PID
	now := time.Now().UTC()
	metadata.StartedAt = &now
	if err := hypervisor.WritePID(b.paths.InstancePID(id), process); err != nil {
		return state.InstanceMetadata{}, errors.Join(
			fmt.Errorf("persist image exporter VMM PID: %w", err),
			b.terminateVMM(metadata, process),
		)
	}
	if err := b.persistRuntimeState(&metadata, types.RuntimeStateStarted); err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("persist image exporter runtime metadata: %w", err)
	}
	return metadata, nil
}

func (b *Backend) prepareImageExporter(ctx context.Context, id string, source state.InstanceMetadata) (state.InstanceMetadata, error) {
	platform, err := imagecache.ParsePlatform(source.Platform)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	metadata := state.NewInstanceMetadata(types.CreateRequest{
		ID:          id,
		Image:       source.Image,
		CPUQuota:    imageExporterVCPUs,
		MemoryQuota: imageExporterMemoryGiB,
	}, source.Hypervisor, platform)
	if err := initializeInstanceIdentity(&metadata); err != nil {
		return state.InstanceMetadata{}, err
	}
	metadata.ImageExportSource = source.ID
	metadata.ResolvedImage = source.ResolvedImage
	metadata.RootfsDisk = source.RootfsDisk
	metadata.OverlayDisk = b.paths.InstanceOverlay(id)
	metadata.ConfigDisk = b.paths.InstanceConfigDisk(id)
	metadata.SocketPath, metadata.VsockSocket = b.runtimeSocketPaths(id, metadata.Hypervisor)
	metadata.VsockCID = vsock.GuestCID
	metadata.HypervisorBin, err = b.hypervisorBinary(ctx, metadata.Hypervisor)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	if err := os.MkdirAll(b.paths.InstanceLogsDir(id), filemode.SharedDirectory); err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("create image exporter logs directory: %w", err)
	}
	if err := forkvm.CopyFile(source.OverlayDisk, metadata.OverlayDisk); err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("clone overlay disk for the image exporter: %w", err)
	}
	if err := configdrive.Write(metadata.ConfigDisk, configdrive.Config{
		InitMode:  configdrive.InitModeImageExport,
		Hostname:  instanceHostname(id),
		MachineID: instanceMachineID(id),
	}); err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("create image exporter config drive: %w", err)
	}
	if err := b.writeInstance(metadata); err != nil {
		return state.InstanceMetadata{}, err
	}
	return metadata, nil
}

func (b *Backend) dialImageExporter(ctx context.Context, metadata state.InstanceMetadata) (net.Conn, error) {
	readinessCtx, cancel := context.WithTimeout(ctx, guestReadinessTimeout)
	defer cancel()
	var conn net.Conn
	err := retryGuestOperation(
		readinessCtx,
		func() error {
			var dialErr error
			conn, dialErr = vsock.DialContext(readinessCtx, metadata.VsockSocket, rootfsexport.Port)
			return dialErr
		},
		func(error) bool { return b.processRunning(readinessCtx, metadata) },
	)
	if err != nil {
		return nil, fmt.Errorf("wait for the image exporter: %w%s", err, b.guestConsoleExcerpt(metadata.ID))
	}
	return conn, nil
}

func (b *Backend) discardImageExporter(ctx context.Context, id string) error {
	metadata, err := state.ReadInstanceMetadata(b.paths, id)
	if errors.Is(err, os.ErrNotExist) {
		return b.removeInstanceStateDirectories(id)
	}
	if err != nil {
		return err
	}
	if process := b.runningProcess(ctx, metadata); process.Running() {
		if err := hypervisor.Terminate(process, vmmTerminationGracePeriod); err != nil {
			return fmt.Errorf("terminate image exporter VMM: %w", err)
		}
	}
	b.removeProcessArtifacts(ctx, metadata)
	if err := b.removeInstanceStateDirectories(id); err != nil {
		return fmt.Errorf("remove image exporter state: %w", err)
	}
	return nil
}

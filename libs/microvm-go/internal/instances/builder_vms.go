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

package instances

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds/builder"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instances/rollback"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const builderStopGraceSeconds = 10

type BuilderVMs struct {
	manager *Manager
}

func (vms BuilderVMs) Start(ctx context.Context, spec builder.Spec) (phases builder.Phases, returnErr error) {
	m := vms.manager
	if spec.ID == "" {
		return builder.Phases{}, errors.New("builder VM ID is required")
	}
	if spec.Tenant == "" {
		return builder.Phases{}, errors.New("builder tenant is required")
	}
	guard, err := m.lifecycle.Lock(ctx, spec.ID)
	if err != nil {
		return builder.Phases{}, fmt.Errorf("acquire builder lifecycle lock: %w", err)
	}
	defer guard.Release()

	reservation, err := m.reserveBuilderResources(ctx, spec)
	if err != nil {
		return builder.Phases{}, err
	}
	defer reservation.Finish()

	transaction := rollback.NewTransaction()
	defer func() {
		if rollbackErr := transaction.Rollback(ctx); rollbackErr != nil {
			returnErr = errors.Join(returnErr, rollbackErr)
		}
	}()
	if err := transaction.Defer("builder instance directory", func(context.Context) error {
		return m.removeInstanceStateDirectories(spec.ID)
	}); err != nil {
		return builder.Phases{}, err
	}

	imageStartedAt := time.Now()
	record, err := m.images.Ensure(ctx, spec.BuilderImage, nil, spec.Platform, microvm.PullIfNotPresent)
	if err != nil {
		return builder.Phases{}, fmt.Errorf("materialize builder image: %w", err)
	}
	phases.BuilderImage = time.Since(imageStartedAt)
	prepareStartedAt := time.Now()
	metadata, err := m.prepareBuilder(ctx, spec, record, transaction)
	if err != nil {
		return builder.Phases{}, err
	}
	reservation.Finish()
	phases.Prepare = time.Since(prepareStartedAt)

	launchStartedAt := time.Now()
	if err := m.launchBuilder(ctx, metadata, transaction); err != nil {
		return builder.Phases{}, err
	}
	phases.Launch = time.Since(launchStartedAt)
	transaction.Commit()
	return phases, nil
}

func (vms BuilderVMs) DiskHeadroom(id string) (int64, error) {
	m := vms.manager
	metadata, err := m.readBuilder(id)
	if err != nil {
		return 0, err
	}
	disks := []string{m.paths.InstanceOverlay(id)}
	for _, disk := range metadata.AdditionalDisks {
		disks = append(disks, disk.Path)
	}
	usedGiB := admission.DiskGiB(diskusage.FilesAllocatedBytes(disks))
	return max(0, metadata.StorageQuota+metadata.AdditionalDiskQuota-usedGiB), nil
}

func (m *Manager) reserveBuilderResources(ctx context.Context, spec builder.Spec) (*admission.Reservation, error) {
	resources := admission.Footprint(spec.CPUVCPUs, spec.MemoryGiB, 0, 0).WithNetwork(m.networks.Capacity() > 0)
	shape := resources
	overlayGiB, stateGiB := spec.DiskQuotas()
	shape.DiskGiB = overlayGiB + stateGiB
	if err := m.admission.ValidateShape(spec.ID, shape); err != nil {
		return nil, err
	}
	return m.admission.Reserve(ctx, spec.ID, resources)
}

func (m *Manager) prepareBuilder(
	ctx context.Context,
	spec builder.Spec,
	record images.Record,
	transaction *rollback.Transaction,
) (instancestore.Record, error) {
	platform, err := imageref.ParsePlatform(record.Platform)
	if err != nil {
		return instancestore.Record{}, err
	}
	if err := platform.RequireNative(); err != nil {
		return instancestore.Record{}, err
	}
	overlayGiB, stateGiB := spec.DiskQuotas()
	createRequest := microvm.CreateRequest{
		ID:           spec.ID,
		Pod:          spec.Pod(),
		Platform:     spec.Platform,
		CPUQuota:     spec.CPUVCPUs,
		MemoryQuota:  spec.MemoryGiB,
		StorageQuota: overlayGiB,
	}
	metadata, err := m.prepareBuilderInstance(ctx, createRequest, record, platform)
	if err != nil {
		if instanceHasNetwork(metadata) {
			err = errors.Join(err, annotate("release builder network after preparation failure", m.releaseNetwork(context.WithoutCancel(ctx), metadata)))
		}
		return instancestore.Record{}, err
	}
	if instanceHasNetwork(metadata) {
		if err := transaction.Defer("builder network", func(rollbackCtx context.Context) error {
			return m.releaseNetwork(rollbackCtx, metadata)
		}); err != nil {
			return instancestore.Record{}, err
		}
	}
	metadata.BuildTenant = spec.Tenant
	metadata.AdditionalDisks = []instancestore.Disk{{Path: spec.StateDisk, Serial: guestconfig.BuilderStateDiskSerial, Format: vmm.DiskFormatEXT4, Readonly: false}}
	metadata.AdditionalDiskQuota = stateGiB
	if err := spec.WriteConfigDrive(metadata, record.ConfigDriveImage()); err != nil {
		return instancestore.Record{}, err
	}
	if err := m.writeInstance(metadata); err != nil {
		return instancestore.Record{}, err
	}
	return metadata, nil
}

func (m *Manager) launchBuilder(ctx context.Context, metadata instancestore.Record, transaction *rollback.Transaction) error {
	process, err := m.launcher.Start(ctx, records.VMSpec(metadata), vm.Assets{})
	if err != nil {
		return err
	}
	if err := transaction.Defer("builder VMM process", func(rollbackCtx context.Context) error {
		return m.launcher.Terminate(rollbackCtx, process)
	}); err != nil {
		return err
	}
	metadata.PID = process.PID
	now := time.Now().UTC()
	metadata.StartedAt = &now
	if err := vmm.WritePID(m.paths.InstancePID(metadata.ID), process); err != nil {
		return fmt.Errorf("persist builder VMM PID: %w", err)
	}
	if err := m.PersistState(&metadata, microvm.StateStarted); err != nil {
		return fmt.Errorf("persist builder runtime metadata: %w", err)
	}
	return nil
}

func (vms BuilderVMs) Stop(ctx context.Context, id string) error {
	m := vms.manager
	guard, err := m.lifecycle.Lock(ctx, id)
	if err != nil {
		return fmt.Errorf("acquire builder lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readBuilder(id)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	return m.reconcileInternalBuilder(ctx, metadata)
}

func (vms BuilderVMs) Dial(ctx context.Context, id string, port uint16) (net.Conn, error) {
	m := vms.manager
	guard, err := m.lifecycle.ReadLock(ctx, id)
	if err != nil {
		return nil, fmt.Errorf("acquire builder lifecycle read lock: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readBuilder(id)
	if err != nil {
		return nil, err
	}
	connection, err := vmsocket.DialVSock(ctx, metadata.VsockSocket, int(port))
	if err != nil && !m.launcher.VM(records.VMSpec(metadata)).Running(ctx) {
		return nil, errors.Join(builder.ErrBuilderExited, err)
	}
	return connection, err
}

func (m *Manager) drainBuilder(ctx context.Context, metadata instancestore.Record) {
	if _, err := m.launcher.VM(records.VMSpec(metadata)).DrainWorkload(ctx, guest.WorkloadStopRequest{GraceSeconds: builderStopGraceSeconds, Explicit: true}); err != nil {
		m.logger.WarnContext(ctx, "BuildKit did not shut down cleanly; its build cache may be discarded", "builder_id", metadata.ID, "error", err)
	}
}

func (m *Manager) readBuilder(id string) (instancestore.Record, error) {
	metadata, err := instancestore.Read(m.paths, id)
	if err != nil {
		return instancestore.Record{}, err
	}
	if records.VMKind(metadata) != vmspec.KindBuilder {
		return instancestore.Record{}, microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationReadBuilder,
			"instance %s is not an internal builder",
			id,
		)
	}
	return metadata, nil
}

func (m *Manager) prepareBuilderInstance(
	ctx context.Context,
	request microvm.CreateRequest,
	record images.Record,
	platform imageref.Platform,
) (instancestore.Record, error) {
	metadata := instancestore.NewRecord(request, platform.String(), uuid.NewString())
	if err := records.InitializeIdentity(&metadata); err != nil {
		return metadata, err
	}
	metadata.ContainerImages = m.containerImageRecords(request.Pod, []images.Record{record})
	m.assignInstancePaths(&metadata)
	metadata.VsockCID = vmsocket.GuestCID
	metadata.State = microvm.StateCreating

	hypervisorBinary, err := m.launcher.Binary(ctx)
	if err != nil {
		return metadata, err
	}
	metadata.HypervisorBin = hypervisorBinary
	if err := os.MkdirAll(m.paths.InstanceLogsDir(request.ID), fileio.SharedDirectory); err != nil {
		return metadata, fmt.Errorf("create builder logs directory: %w", err)
	}
	if err := m.volumes.CreateOverlay(ctx, metadata.OverlayDisk, request.StorageQuota); err != nil {
		return metadata, err
	}
	allocation, err := m.networks.Allocate(ctx, request.ID)
	if err != nil {
		return metadata, err
	}
	applyNetworkAllocation(&metadata, allocation)
	return metadata, m.applyInstanceEgressPolicy(ctx, metadata)
}

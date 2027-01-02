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
	"cmp"
	"context"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const housekeepingVMs = 1

type utilityRun struct {
	memoryGiB int64
	diskGiB   int64
	prepare   func(id string) (instancestore.Record, error)
	use       func(metadata instancestore.Record) error
}

func (m *Manager) runUtilityVM(ctx context.Context, spec utilityRun) (returnErr error) {
	id := uuid.NewString()
	guard, err := m.lifecycle.Lock(ctx, id)
	if err != nil {
		return fmt.Errorf("acquire utility VM lifecycle lock: %w", err)
	}
	defer guard.Release()
	m.admission.BeginRelease(id)
	defer m.admission.EndRelease(id)
	claim, err := m.claimUtilityCapacity(ctx, id, cmp.Or(spec.memoryGiB, vm.UtilityMemoryGiB), spec.diskGiB)
	if err != nil {
		return err
	}
	defer claim.release()
	defer func() {
		returnErr = errors.Join(returnErr, m.discardUtilityVM(context.WithoutCancel(ctx), id))
	}()
	if err := os.MkdirAll(m.paths.InstanceLogsDir(id), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create utility VM logs directory: %w", err)
	}
	metadata, err := spec.prepare(id)
	if err != nil {
		return err
	}
	metadata.Housekeeping = claim.housekeeping
	metadata, err = m.launchUtilityVM(ctx, metadata)
	claim.reservation.Finish()
	if err != nil {
		return err
	}
	return spec.use(metadata)
}

type utilityClaim struct {
	reservation  *admission.Reservation
	housekeeping bool
	release      func()
}

func (m *Manager) claimUtilityCapacity(ctx context.Context, id string, memoryGiB, diskGiB int64) (utilityClaim, error) {
	reservation, err := m.templates.ReserveDisk(ctx, id, admission.Footprint(vm.UtilityVCPUs, memoryGiB, diskGiB, 0))
	if err == nil {
		return utilityClaim{reservation: reservation, release: reservation.Finish}, nil
	}
	if !microvm.HasCode(err, microvm.CodeInsufficientCPU, microvm.CodeInsufficientMemory) {
		return utilityClaim{}, err
	}
	select {
	case <-ctx.Done():
		return utilityClaim{}, fmt.Errorf("wait for the housekeeping VM: %w", errors.Join(err, context.Cause(ctx)))
	case m.housekeeping <- struct{}{}:
	}
	reservation, err = m.templates.ReserveDisk(ctx, id, admission.Footprint(0, 0, diskGiB, 0))
	if err != nil {
		<-m.housekeeping
		return utilityClaim{}, err
	}
	return utilityClaim{reservation: reservation, housekeeping: true, release: func() {
		reservation.Finish()
		<-m.housekeeping
	}}, nil
}

func (m *Manager) newUtilityRecord(ctx context.Context, id, platform string, request microvm.CreateRequest) (instancestore.Record, error) {
	request.ID = id
	request.CPUQuota = vm.UtilityVCPUs
	request.MemoryQuota = cmp.Or(request.MemoryQuota, vm.UtilityMemoryGiB)
	metadata := instancestore.NewRecord(request, platform, uuid.NewString())
	if err := records.InitializeIdentity(&metadata); err != nil {
		return instancestore.Record{}, err
	}
	metadata.ConfigDisk = m.paths.InstanceConfigDisk(id)
	metadata.SocketPath, metadata.VsockSocket = m.launcher.SocketPaths(id)
	metadata.VsockCID = vmsocket.GuestCID
	hypervisorBinary, err := m.launcher.Binary(ctx)
	if err != nil {
		return instancestore.Record{}, err
	}
	metadata.HypervisorBin = hypervisorBinary
	return metadata, nil
}

func (m *Manager) writeUtilityConfig(metadata instancestore.Record, boot vm.UtilityBoot) error {
	if err := vm.WriteUtilityConfig(vm.UtilitySpec{Spec: records.VMSpec(metadata), UtilityBoot: boot}); err != nil {
		return err
	}
	return m.writeInstance(metadata)
}

func (m *Manager) launchUtilityVM(ctx context.Context, metadata instancestore.Record) (instancestore.Record, error) {
	process, err := m.launcher.StartUtility(ctx, records.VMSpec(metadata))
	if err != nil {
		return instancestore.Record{}, err
	}
	metadata.PID = process.PID
	now := time.Now().UTC()
	metadata.StartedAt = &now
	if err := m.PersistState(&metadata, microvm.StateStarted); err != nil {
		return instancestore.Record{}, fmt.Errorf("persist utility VM runtime metadata: %w", err)
	}
	return metadata, nil
}

func (m *Manager) discardUtilityVM(ctx context.Context, id string) error {
	metadata, err := instancestore.Read(m.paths, id)
	if errors.Is(err, os.ErrNotExist) {
		return m.removeInstanceStateDirectories(id)
	}
	if err != nil {
		return err
	}
	if err := m.launcher.VM(records.VMSpec(metadata)).Discard(ctx); err != nil {
		return err
	}
	if err := m.removeInstanceStateDirectories(id); err != nil {
		return fmt.Errorf("remove utility VM state: %w", err)
	}
	return nil
}

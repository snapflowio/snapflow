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
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
)

func (m *Manager) MaintainFilesystem(ctx context.Context, maintenance blockstore.Maintenance) (fsmaintenance.Result, error) {
	var result fsmaintenance.Result
	err := m.runUtilityVM(ctx, utilityRun{
		diskGiB: maintenance.DiskGiB,
		prepare: func(id string) (instancestore.Record, error) {
			return m.prepareFilesystemMaintainer(ctx, id, maintenance)
		},
		use: func(metadata instancestore.Record) (err error) {
			result, err = m.requestMaintenance(ctx, metadata, fsmaintenance.Request{
				Operation: maintenance.Operation, Header: maintenance.Header, Body: maintenance.Body,
			})
			return err
		},
	})
	return result, err
}

func (m *Manager) requestMaintenance(ctx context.Context, metadata instancestore.Record, request fsmaintenance.Request) (fsmaintenance.Result, error) {
	utility := m.launcher.VM(records.VMSpec(metadata))
	conn, err := utility.Dial(ctx, fsmaintenance.Port)
	if err != nil {
		return fsmaintenance.Result{}, err
	}
	result, err := fsmaintenance.Run(ctx, m.logger, conn, request)
	if err != nil {
		return result, utility.WithGuestConsole(ctx, fmt.Errorf("%s in a utility VM: %w", request.Operation, err))
	}
	return result, nil
}

func (m *Manager) prepareFilesystemMaintainer(ctx context.Context, id string, maintenance blockstore.Maintenance) (instancestore.Record, error) {
	if maintenance.Stage != nil {
		if err := maintenance.Stage(); err != nil {
			return instancestore.Record{}, err
		}
	}
	metadata, err := m.newUtilityRecord(ctx, id, imageref.MachinePlatform().String(), microvm.CreateRequest{})
	if err != nil {
		return instancestore.Record{}, err
	}
	metadata.FilesystemMaintenance = string(maintenance.Operation)
	metadata.AdditionalDiskQuota = maintenance.DiskGiB
	metadata.AdditionalDisks = []instancestore.Disk{{Path: maintenance.Target, Serial: fsmaintenance.TargetSerial, Format: vmm.DiskFormatRaw, Private: true}}
	if maintenance.Operation.UsesScratch() {
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, instancestore.Disk{Path: maintenance.Scratch, Serial: fsmaintenance.ScratchSerial, Format: vmm.DiskFormatEXT4, Private: true})
	}
	if err := m.writeUtilityConfig(metadata, vm.UtilityBoot{InitMode: guestconfig.InitModeFilesystemMaintenance}); err != nil {
		return instancestore.Record{}, err
	}
	return metadata, nil
}

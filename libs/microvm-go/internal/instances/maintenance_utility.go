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
	"github.com/snapflowio/microvm-go/internal/configdrive"
	"github.com/snapflowio/microvm-go/internal/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

func (m *Manager) MaintainFilesystem(ctx context.Context, maintenance volumes.Maintenance) (fsmaintenance.Result, error) {
	var result fsmaintenance.Result
	err := m.runUtilityVM(ctx, utilityRun{
		diskGiB: maintenance.DiskGiB,
		prepare: func(id string) (instancestore.Record, error) {
			return m.prepareFilesystemMaintainer(ctx, id, maintenance)
		},
		use: func(metadata instancestore.Record) error {
			utility := m.launcher.VM(vmSpec(metadata))
			conn, err := utility.Dial(ctx, fsmaintenance.Port)
			if err != nil {
				return err
			}
			result, err = fsmaintenance.Run(ctx, m.logger, conn, fsmaintenance.Request{
				Operation: maintenance.Operation, Header: maintenance.Header, Body: maintenance.Body,
			})
			if err != nil {
				return utility.WithGuestConsole(ctx, fmt.Errorf("%s in a utility VM: %w", maintenance.Operation, err))
			}
			return nil
		},
	})
	return result, err
}

func (m *Manager) prepareFilesystemMaintainer(ctx context.Context, id string, maintenance volumes.Maintenance) (instancestore.Record, error) {
	if maintenance.Stage != nil {
		if err := maintenance.Stage(); err != nil {
			return instancestore.Record{}, err
		}
	}
	metadata, err := m.newUtilityRecord(ctx, id, images.MachinePlatform().String(), microvm.CreateRequest{})
	if err != nil {
		return instancestore.Record{}, err
	}
	metadata.FilesystemMaintenance = string(maintenance.Operation)
	metadata.AdditionalDiskQuota = maintenance.DiskGiB
	metadata.AdditionalDisks = []instancestore.Disk{{Path: maintenance.Target, Private: true}}
	if maintenance.Operation.UsesScratch() {
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, instancestore.Disk{Path: maintenance.Scratch, Private: true})
	}
	if err := m.writeUtilityConfig(metadata, configdrive.InitModeFilesystemMaintenance); err != nil {
		return instancestore.Record{}, err
	}
	return metadata, nil
}

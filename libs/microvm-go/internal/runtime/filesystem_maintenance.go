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
	"net/http"
	"os"

	"github.com/snapflowio/microvm-go/ext4"
	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/internal/atomicfile"
	"github.com/snapflowio/microvm-go/internal/configdrive"
	"github.com/snapflowio/microvm-go/internal/forkvm"
	"github.com/snapflowio/microvm-go/internal/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/types"
)

type filesystemMaintenance struct {
	operation fsmaintenance.Operation
	target    string
	scratch   string
	diskGiB   int64
	header    http.Header
	body      io.Reader
	stage     func() error
}

type filesystemMaintainer struct {
	backend *Backend
}

func isFilesystemMaintainer(metadata state.InstanceMetadata) bool {
	return metadata.FilesystemMaintenance != ""
}

func (maintainer filesystemMaintainer) Grow(ctx context.Context, path string, targetBytes int64, prepare func(staging string) error) error {
	return maintainer.backend.maintainCopy(ctx, path, targetBytes, fsmaintenance.OperationGrow, func(staging string) error {
		info, err := os.Stat(staging)
		if err != nil {
			return fmt.Errorf("inspect the staged filesystem: %w", err)
		}
		if targetBytes < info.Size() {
			return fmt.Errorf("filesystem image cannot shrink from %d to %d bytes", info.Size(), targetBytes)
		}
		if err := os.Truncate(staging, targetBytes); err != nil {
			return fmt.Errorf("grow the staged filesystem image: %w", err)
		}
		if prepare == nil {
			return nil
		}
		return prepare(staging)
	})
}

func (maintainer filesystemMaintainer) EnsureJournal(ctx context.Context, path string) error {
	journaled, err := ext4.HasJournal(path)
	if err != nil || journaled {
		return err
	}
	return maintainer.backend.maintainCopy(ctx, path, 0, fsmaintenance.OperationAddJournal, nil)
}

func (maintainer filesystemMaintainer) Repair(ctx context.Context, path string) error {
	_, err := maintainer.backend.maintainFilesystem(ctx, filesystemMaintenance{
		operation: fsmaintenance.OperationRepair, target: path,
	})
	return errors.Join(err, restoreDaemonOwnership(path))
}

func (b *Backend) EnsureFilesystemJournal(ctx context.Context, path string) error {
	return b.filesystems.EnsureJournal(ctx, path)
}

func (b *Backend) maintainCopy(ctx context.Context, path string, stagedBytes int64, operation fsmaintenance.Operation, prepare func(staging string) error) (returnErr error) {
	staging := ext4.MaintenanceStaging(path)
	if err := resourcecleanup.Remove(staging, "interrupted filesystem maintenance image"); err != nil {
		return err
	}
	info, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("inspect the filesystem for maintenance: %w", err)
	}
	installed := false
	defer func() {
		if !installed {
			returnErr = errors.Join(returnErr, resourcecleanup.Remove(staging, "staged filesystem maintenance image"))
		}
	}()
	if _, err := b.maintainFilesystem(ctx, filesystemMaintenance{
		operation: operation, target: staging, diskGiB: bytesToGiBCeil(max(info.Size(), stagedBytes)),
		stage: func() error {
			if err := forkvm.CopyFile(ctx, path, staging); err != nil {
				return fmt.Errorf("stage the filesystem for maintenance: %w", err)
			}
			if prepare == nil {
				return nil
			}
			return prepare(staging)
		},
	}); err != nil {
		return err
	}
	if err := restoreDaemonOwnership(staging); err != nil {
		return err
	}
	if err := atomicfile.Commit(staging); err != nil {
		return fmt.Errorf("sync the maintained filesystem: %w", err)
	}
	if err := os.Rename(staging, path); err != nil {
		return fmt.Errorf("install the maintained filesystem: %w", err)
	}
	installed = true
	if err := atomicfile.Commit(path); err != nil {
		return fmt.Errorf("sync the installed filesystem: %w", err)
	}
	return nil
}

func (b *Backend) maintainFilesystem(ctx context.Context, maintenance filesystemMaintenance) (fsmaintenance.Result, error) {
	var result fsmaintenance.Result
	err := b.runUtilityVM(ctx, utilityVMSpec{
		diskGiB: maintenance.diskGiB,
		prepare: func(id string) (state.InstanceMetadata, error) {
			return b.prepareFilesystemMaintainer(ctx, id, maintenance)
		},
		use: func(metadata state.InstanceMetadata) error {
			conn, err := b.dialUtilityVM(ctx, metadata, fsmaintenance.Port)
			if err != nil {
				return err
			}
			result, err = fsmaintenance.Run(ctx, conn, fsmaintenance.Request{
				Operation: maintenance.operation, Header: maintenance.header, Body: maintenance.body,
			})
			if err != nil {
				return fmt.Errorf("%s in a utility VM: %w%s", maintenance.operation, err, b.guestConsoleExcerpt(metadata.ID))
			}
			return nil
		},
	})
	return result, err
}

func (b *Backend) prepareFilesystemMaintainer(ctx context.Context, id string, maintenance filesystemMaintenance) (state.InstanceMetadata, error) {
	if maintenance.stage != nil {
		if err := maintenance.stage(); err != nil {
			return state.InstanceMetadata{}, err
		}
	}
	hv, err := b.utilityHypervisor(ctx)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	metadata, err := b.newUtilityMetadata(ctx, id, types.CreateRequest{}, hv)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	metadata.FilesystemMaintenance = string(maintenance.operation)
	metadata.AdditionalDiskQuota = maintenance.diskGiB
	metadata.AdditionalDisks = []hypervisor.Disk{{Path: maintenance.target, Private: true}}
	if maintenance.operation.UsesScratch() {
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, hypervisor.Disk{Path: maintenance.scratch, Private: true})
	}
	if err := b.writeUtilityConfig(metadata, configdrive.InitModeFilesystemMaintenance); err != nil {
		return state.InstanceMetadata{}, err
	}
	return metadata, nil
}

func maintenanceDisks(metadata state.InstanceMetadata) []hypervisor.Disk {
	return append([]hypervisor.Disk{{Path: metadata.ConfigDisk, Readonly: true}}, metadata.AdditionalDisks...)
}

func restoreDaemonOwnership(path string) error {
	if err := os.Lchown(path, os.Geteuid(), os.Getegid()); err != nil {
		return fmt.Errorf("return %s to the daemon ownership: %w", path, err)
	}
	return nil
}

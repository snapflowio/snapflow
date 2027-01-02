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

package blockstore

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/filecopy"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
)

type Maintenance struct {
	Operation fsmaintenance.Operation
	Target    string
	Scratch   string
	DiskGiB   int64
	Header    http.Header
	Body      io.Reader
	Stage     func() error
}

type Maintainer interface {
	MaintainFilesystem(ctx context.Context, maintenance Maintenance) (fsmaintenance.Result, error)
}

type Filesystems struct {
	maintain Maintainer
}

func NewFilesystems(maintain Maintainer) Filesystems {
	return Filesystems{maintain: maintain}
}

func (filesystems Filesystems) Grow(ctx context.Context, path string, targetBytes int64, prepare func(staging string) error) error {
	return filesystems.maintainCopy(ctx, path, targetBytes, fsmaintenance.OperationGrow, func(staging string) error {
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

func (filesystems Filesystems) GrowInPlace(ctx context.Context, path string, targetBytes int64) error {
	if err := os.Truncate(path, targetBytes); err != nil {
		return fmt.Errorf("extend the filesystem image: %w", err)
	}
	return filesystems.maintainInPlace(ctx, path, fsmaintenance.OperationGrow)
}

func (filesystems Filesystems) EnsureJournal(ctx context.Context, path string) error {
	journaled, err := ext4.HasJournal(path)
	if err != nil || journaled {
		return err
	}
	return filesystems.maintainCopy(ctx, path, 0, fsmaintenance.OperationAddJournal, nil)
}

func (filesystems Filesystems) Repair(ctx context.Context, path string) error {
	return filesystems.maintainInPlace(ctx, path, fsmaintenance.OperationRepair)
}

func (filesystems Filesystems) maintainInPlace(ctx context.Context, path string, operation fsmaintenance.Operation) error {
	_, err := filesystems.maintain.MaintainFilesystem(ctx, Maintenance{Operation: operation, Target: path})
	return errors.Join(err, fileio.ReclaimOwnership(path))
}

func (filesystems Filesystems) maintainCopy(ctx context.Context, path string, stagedBytes int64, operation fsmaintenance.Operation, prepare func(staging string) error) (returnErr error) {
	staging := ext4.MaintenanceStaging(path)
	if err := fileio.Remove(staging, "interrupted filesystem maintenance image"); err != nil {
		return err
	}
	info, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("inspect the filesystem for maintenance: %w", err)
	}
	installed := false
	defer func() {
		if !installed {
			returnErr = errors.Join(returnErr, fileio.Remove(staging, "staged filesystem maintenance image"))
		}
	}()
	if _, err := filesystems.maintain.MaintainFilesystem(ctx, Maintenance{
		Operation: operation, Target: staging, DiskGiB: admission.DiskGiB(max(info.Size(), stagedBytes)),
		Stage: func() error {
			if err := filecopy.File(ctx, path, staging); err != nil {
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
	if err := fileio.ReclaimOwnership(staging); err != nil {
		return err
	}
	if err := fileio.SyncPaths(staging); err != nil {
		return fmt.Errorf("sync the maintained filesystem: %w", err)
	}
	if err := os.Rename(staging, path); err != nil {
		return fmt.Errorf("install the maintained filesystem: %w", err)
	}
	installed = true
	if err := fileio.SyncPaths(path); err != nil {
		return fmt.Errorf("sync the installed filesystem: %w", err)
	}
	return nil
}

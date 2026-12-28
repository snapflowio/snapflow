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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/hcs_windows.go and vm_windows.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/Microsoft/go-winio/pkg/guid"
	"golang.org/x/sys/windows"
)

const releasePollInterval = 50 * time.Millisecond

type fileAccess struct {
	api      *computeCore
	machine  guid.GUID
	reader   *windows.SID
	lockPath string
	shared   []string
	granted  []string
	writable []string
}

func grantFileAccess(api *computeCore, machine guid.GUID, config Config) (*fileAccess, error) {
	reader, err := windows.StringToSid(workerAccount(machine))
	if err != nil {
		return nil, fmt.Errorf("identify the virtual machine account: %w", err)
	}
	access := &fileAccess{api: api, machine: machine, reader: reader, lockPath: config.AccessLockPath}
	shared := []string{config.KernelPath, config.InitrdPath}
	for _, disk := range config.Disks {
		if disk.ReadOnly {
			shared = append(shared, disk.Path)
			continue
		}
		access.writable = append(access.writable, disk.Path)
	}
	slices.Sort(shared)
	access.shared = slices.Compact(shared)
	if err := grantSharedRead(access.lockPath, access.shared, reader); err != nil {
		return nil, errors.Join(err, access.revoke())
	}
	for _, file := range access.writable {
		if err := access.change(api.grantVMAccess, file); err != nil {
			return nil, errors.Join(fmt.Errorf("give the virtual machine access to %s: %w", file, err), access.revoke())
		}
		access.granted = append(access.granted, file)
	}
	return access, nil
}

func (a *fileAccess) change(procedure *windows.LazyProc, file string) error {
	identifier, err := windows.UTF16PtrFromString(a.machine.String())
	if err != nil {
		return err
	}
	path, err := windows.UTF16PtrFromString(file)
	if err != nil {
		return err
	}
	return resultError(invoke(procedure, pointer(identifier), pointer(path)))
}

func (a *fileAccess) revoke() error {
	failures := []error{revokeSharedRead(a.lockPath, a.shared, a.reader)}
	a.shared = nil
	for _, file := range a.granted {
		if err := a.change(a.api.revokeVMAccess, file); err != nil && !errors.Is(err, windows.ERROR_FILE_NOT_FOUND) {
			failures = append(failures, fmt.Errorf("revoke the virtual machine's access to %s: %w", file, err))
		}
	}
	a.granted = nil
	return errors.Join(failures...)
}

func (a *fileAccess) awaitRelease(ctx context.Context) error {
	for _, disk := range a.writable {
		if err := awaitFileRelease(ctx, disk); err != nil {
			return err
		}
	}
	return nil
}

func awaitFileRelease(ctx context.Context, file string) error {
	path, err := windows.UTF16PtrFromString(file)
	if err != nil {
		return fmt.Errorf("encode the disk path: %w", err)
	}
	ticker := time.NewTicker(releasePollInterval)
	defer ticker.Stop()
	for {
		handle, err := windows.CreateFile(path, windows.GENERIC_READ, 0, nil, windows.OPEN_EXISTING, windows.FILE_ATTRIBUTE_NORMAL, 0)
		if err == nil {
			return windows.CloseHandle(handle)
		}
		if errors.Is(err, windows.ERROR_FILE_NOT_FOUND) {
			return nil
		}
		if !errors.Is(err, windows.ERROR_SHARING_VIOLATION) {
			return fmt.Errorf("inspect disk %s: %w", file, err)
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("disk %s is still in use by the stopped virtual machine: %w", file, context.Cause(ctx))
		case <-ticker.C:
		}
	}
}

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

//go:build windows

package scopes

import (
	"errors"
	"fmt"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	scopePrefix           = "snapflow-vm-"
	kernelLibrary         = "kernel32.dll"
	openJobProcedure      = "OpenJobObjectW"
	processInJobProcedure = "IsProcessInJob"
	jobObjectQuery        = 0x0004
	callFailed            = 0
)

func ScopeName(id string) string {
	return scopePrefix + id
}

func JoinScope(id string) (windows.Handle, error) {
	name, err := windows.UTF16PtrFromString(ScopeName(id))
	if err != nil {
		return 0, fmt.Errorf("encode the resource scope name of microVM %s: %w", id, err)
	}
	job, err := windows.CreateJobObject(nil, name)
	if err != nil {
		return 0, fmt.Errorf("create the resource scope of microVM %s: %w", id, err)
	}
	if err := windows.AssignProcessToJobObject(job, windows.CurrentProcess()); err != nil {
		return 0, errors.Join(fmt.Errorf("join the resource scope of microVM %s: %w", id, err), windows.CloseHandle(job))
	}
	return job, nil
}

func ProcessInScope(pid int, id string) (_ bool, returnErr error) {
	job, found, err := openScope(id)
	if err != nil || !found {
		return false, err
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(job)) }()
	process, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION, false, uint32(pid))
	if errors.Is(err, windows.ERROR_INVALID_PARAMETER) {
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("open process %d: %w", pid, err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(process)) }()
	var member int32
	if succeeded, _, callErr := kernelProcedure(processInJobProcedure).Call(uintptr(process), uintptr(job), uintptr(unsafe.Pointer(&member))); succeeded == callFailed {
		return false, fmt.Errorf("check whether process %d is in the resource scope of microVM %s: %w", pid, id, callErr)
	}
	return member != 0, nil
}

func openScope(id string) (windows.Handle, bool, error) {
	name, err := windows.UTF16PtrFromString(ScopeName(id))
	if err != nil {
		return 0, false, fmt.Errorf("encode the resource scope name of microVM %s: %w", id, err)
	}
	handle, _, callErr := kernelProcedure(openJobProcedure).Call(jobObjectQuery, 0, uintptr(unsafe.Pointer(name)))
	if handle == 0 {
		if errors.Is(callErr, windows.ERROR_FILE_NOT_FOUND) {
			return 0, false, nil
		}
		return 0, false, fmt.Errorf("open the resource scope of microVM %s: %w", id, callErr)
	}
	return windows.Handle(handle), true, nil
}

func kernelProcedure(name string) *windows.LazyProc {
	return windows.NewLazySystemDLL(kernelLibrary).NewProc(name)
}

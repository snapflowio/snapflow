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

package nethost

import (
	"errors"
	"fmt"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	memoryLimitBytes = 4 << 30
	processLimit     = 1
	jobLimits        = windows.JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE | windows.JOB_OBJECT_LIMIT_ACTIVE_PROCESS |
		windows.JOB_OBJECT_LIMIT_JOB_MEMORY | windows.JOB_OBJECT_LIMIT_DIE_ON_UNHANDLED_EXCEPTION
	deniedInterfaces = windows.JOB_OBJECT_UILIMIT_DESKTOP | windows.JOB_OBJECT_UILIMIT_DISPLAYSETTINGS |
		windows.JOB_OBJECT_UILIMIT_EXITWINDOWS | windows.JOB_OBJECT_UILIMIT_GLOBALATOMS |
		windows.JOB_OBJECT_UILIMIT_HANDLES | windows.JOB_OBJECT_UILIMIT_READCLIPBOARD |
		windows.JOB_OBJECT_UILIMIT_SYSTEMPARAMETERS | windows.JOB_OBJECT_UILIMIT_WRITECLIPBOARD
)

func confine(processID int) (_ windows.Handle, returnErr error) {
	job, err := windows.CreateJobObject(nil, nil)
	if err != nil {
		return 0, fmt.Errorf("create the network process job: %w", err)
	}
	defer func() {
		if returnErr != nil {
			returnErr = errors.Join(returnErr, windows.CloseHandle(job))
		}
	}()
	limits := windows.JOBOBJECT_EXTENDED_LIMIT_INFORMATION{
		BasicLimitInformation: windows.JOBOBJECT_BASIC_LIMIT_INFORMATION{
			LimitFlags:         jobLimits,
			ActiveProcessLimit: processLimit,
		},
		JobMemoryLimit: memoryLimitBytes,
	}
	if _, err := windows.SetInformationJobObject(
		job, windows.JobObjectExtendedLimitInformation, uintptr(unsafe.Pointer(&limits)), uint32(unsafe.Sizeof(limits)),
	); err != nil {
		return 0, fmt.Errorf("limit the network process job: %w", err)
	}
	interfaces := windows.JOBOBJECT_BASIC_UI_RESTRICTIONS{UIRestrictionsClass: deniedInterfaces}
	if _, err := windows.SetInformationJobObject(
		job, windows.JobObjectBasicUIRestrictions, uintptr(unsafe.Pointer(&interfaces)), uint32(unsafe.Sizeof(interfaces)),
	); err != nil {
		return 0, fmt.Errorf("restrict the network process job: %w", err)
	}
	process, err := windows.OpenProcess(windows.PROCESS_SET_QUOTA|windows.PROCESS_TERMINATE, false, uint32(processID))
	if err != nil {
		return 0, fmt.Errorf("open the network process: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(process)) }()
	if err := windows.AssignProcessToJobObject(job, process); err != nil {
		return 0, fmt.Errorf("assign the network process to its job: %w", err)
	}
	return job, nil
}

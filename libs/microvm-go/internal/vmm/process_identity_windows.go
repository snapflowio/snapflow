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

package vmm

import (
	"errors"
	"fmt"
	"strconv"

	"golang.org/x/sys/windows"
)

const decimalBase = 10

var errProcessExited = errors.New("the process has exited")

func processStartToken(pid int) (token string, returnErr error) {
	handle, err := windows.OpenProcess(windows.PROCESS_QUERY_LIMITED_INFORMATION|windows.SYNCHRONIZE, false, uint32(pid))
	if err != nil {
		return "", fmt.Errorf("open process %d: %w", pid, err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(handle)) }()
	state, err := windows.WaitForSingleObject(handle, 0)
	if err != nil {
		return "", fmt.Errorf("inspect process %d: %w", pid, err)
	}
	if state == windows.WAIT_OBJECT_0 {
		return "", errProcessExited
	}
	var created, exited, kernel, user windows.Filetime
	if err := windows.GetProcessTimes(handle, &created, &exited, &kernel, &user); err != nil {
		return "", fmt.Errorf("read the start time of process %d: %w", pid, err)
	}
	return strconv.FormatInt(created.Nanoseconds(), decimalBase), nil
}

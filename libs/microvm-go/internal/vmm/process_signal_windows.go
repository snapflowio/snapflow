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
	"os"
	"strconv"
	"syscall"
	"time"

	"golang.org/x/sys/windows"
)

const (
	TerminationGracePeriod = 45 * time.Second
	killedExitCode         = 137
	stopEventPrefix        = "snapflow-vmm-stop-"
	manualReset            = 1
	initiallyUnset         = 0
)

func StopRequests() (<-chan error, error) {
	name, err := stopEventName(os.Getpid())
	if err != nil {
		return nil, err
	}
	event, err := windows.CreateEvent(nil, manualReset, initiallyUnset, name)
	if err != nil {
		return nil, fmt.Errorf("create the stop request event: %w", err)
	}
	requested := make(chan error, 1)
	go func() {
		if _, err := windows.WaitForSingleObject(event, windows.INFINITE); err != nil {
			requested <- fmt.Errorf("wait for a stop request: %w", err)
			return
		}
		requested <- nil
	}()
	return requested, nil
}

func catchesSignal(pid int, signal syscall.Signal) (bool, error) {
	if signal != syscall.SIGTERM {
		return false, nil
	}
	event, found, err := openStopEvent(pid)
	if err != nil || !found {
		return false, err
	}
	if err := windows.CloseHandle(event); err != nil {
		return false, fmt.Errorf("close the stop request event of process %d: %w", pid, err)
	}
	return true, nil
}

func signalProcessGroup(pid int, signal syscall.Signal) error {
	if signal == syscall.SIGTERM {
		return requestStop(pid)
	}
	return stopThenTerminate(pid)
}

func abortProcess(pid int) error {
	return terminate(pid)
}

func stopThenTerminate(pid int) (returnErr error) {
	handle, err := windows.OpenProcess(windows.PROCESS_TERMINATE|windows.SYNCHRONIZE, false, uint32(pid))
	if errors.Is(err, windows.ERROR_INVALID_PARAMETER) {
		return syscall.ESRCH
	}
	if err != nil {
		return fmt.Errorf("open process %d: %w", pid, err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(handle)) }()
	requestErr := requestStop(pid)
	if requestErr == nil {
		state, err := windows.WaitForSingleObject(handle, uint32(TerminationGracePeriod.Milliseconds()))
		if err != nil {
			return fmt.Errorf("wait for process %d to stop: %w", pid, err)
		}
		if state == windows.WAIT_OBJECT_0 {
			return nil
		}
	} else if !errors.Is(requestErr, syscall.ESRCH) {
		return requestErr
	}
	if err := windows.TerminateProcess(handle, killedExitCode); err != nil {
		return fmt.Errorf("terminate process %d: %w", pid, err)
	}
	return nil
}

func requestStop(pid int) (returnErr error) {
	event, found, err := openStopEvent(pid)
	if err != nil {
		return err
	}
	if !found {
		return syscall.ESRCH
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(event)) }()
	if err := windows.SetEvent(event); err != nil {
		return fmt.Errorf("request process %d to stop: %w", pid, err)
	}
	return nil
}

func terminate(pid int) (returnErr error) {
	handle, err := windows.OpenProcess(windows.PROCESS_TERMINATE, false, uint32(pid))
	if errors.Is(err, windows.ERROR_INVALID_PARAMETER) {
		return syscall.ESRCH
	}
	if err != nil {
		return fmt.Errorf("open process %d: %w", pid, err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(handle)) }()
	if err := windows.TerminateProcess(handle, killedExitCode); err != nil {
		return fmt.Errorf("terminate process %d: %w", pid, err)
	}
	return nil
}

func openStopEvent(pid int) (windows.Handle, bool, error) {
	name, err := stopEventName(pid)
	if err != nil {
		return 0, false, err
	}
	event, err := windows.OpenEvent(windows.EVENT_MODIFY_STATE, false, name)
	if errors.Is(err, windows.ERROR_FILE_NOT_FOUND) {
		return 0, false, nil
	}
	if err != nil {
		return 0, false, fmt.Errorf("open the stop request event of process %d: %w", pid, err)
	}
	return event, true, nil
}

func stopEventName(pid int) (*uint16, error) {
	name, err := windows.UTF16PtrFromString(stopEventPrefix + strconv.Itoa(pid))
	if err != nil {
		return nil, fmt.Errorf("encode the stop request event name: %w", err)
	}
	return name, nil
}

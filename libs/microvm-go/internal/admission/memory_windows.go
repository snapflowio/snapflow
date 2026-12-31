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

package admission

import (
	"fmt"
	"unsafe"

	"github.com/docker/go-units"
	"golang.org/x/sys/windows"

	"github.com/snapflowio/microvm-go"
)

const (
	requiredFreeShare          = 80
	operationRequireFreeMemory = "find free machine memory"
)

type memoryStatus struct {
	length                   uint32
	memoryLoad               uint32
	totalPhysical            uint64
	availablePhysical        uint64
	totalPageFile            uint64
	availablePageFile        uint64
	totalVirtual             uint64
	availableVirtual         uint64
	availableExtendedVirtual uint64
}

func readMemory() (memoryStatus, error) {
	status := memoryStatus{}
	status.length = uint32(unsafe.Sizeof(status))
	if succeeded, _, err := windows.NewLazySystemDLL("kernel32.dll").NewProc("GlobalMemoryStatusEx").Call(uintptr(unsafe.Pointer(&status))); succeeded == 0 {
		return memoryStatus{}, fmt.Errorf("read machine memory: %w", err)
	}
	return status, nil
}

func TotalMemory() (uint64, error) {
	status, err := readMemory()
	return status.totalPhysical, err
}

func RequireFreeMemory(guestBytes uint64) error {
	status, err := readMemory()
	if err != nil {
		return err
	}
	required := guestBytes / percent * requiredFreeShare
	if status.availablePhysical >= required {
		return nil
	}
	return microvm.Errorf(
		microvm.CodeInsufficientMemory, operationRequireFreeMemory,
		"%s of memory must be free and %s is; close programs that use a lot of memory",
		units.BytesSize(float64(required)), units.BytesSize(float64(status.availablePhysical)),
	)
}

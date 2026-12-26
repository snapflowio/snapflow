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

package fileio

import (
	"errors"
	"fmt"
	"os"
	"unsafe"

	"golang.org/x/sys/windows"
)

const allocatedRangesPerQuery = 128

type AllocatedRange struct {
	Offset int64
	Length int64
}

func MarkSparse(file *os.File) error {
	return setSparse(file, true)
}

func ClearSparse(file *os.File) error {
	return setSparse(file, false)
}

func setSparse(file *os.File, sparse bool) error {
	var returned uint32
	if err := windows.DeviceIoControl(windows.Handle(file.Fd()), windows.FSCTL_SET_SPARSE, (*byte)(unsafe.Pointer(&sparse)), uint32(unsafe.Sizeof(sparse)), nil, 0, &returned, nil); err != nil {
		return fmt.Errorf("set the sparse flag of %s to %t: %w", file.Name(), sparse, err)
	}
	return nil
}

func ReleaseRange(file *os.File, offset, end int64) error {
	if err := MarkSparse(file); err != nil {
		return err
	}
	released := windows.FileZeroDataInformation{FileOffset: offset, BeyondFinalZero: end}
	var returned uint32
	if err := windows.DeviceIoControl(windows.Handle(file.Fd()), windows.FSCTL_SET_ZERO_DATA, (*byte)(unsafe.Pointer(&released)), uint32(unsafe.Sizeof(released)), nil, 0, &returned, nil); err != nil {
		return fmt.Errorf("release bytes %d to %d of %s: %w", offset, end, file.Name(), err)
	}
	return nil
}

func AllocatedRanges(file *os.File, offset, length int64) ([]AllocatedRange, bool, error) {
	query := AllocatedRange{Offset: offset, Length: length}
	ranges := make([]AllocatedRange, allocatedRangesPerQuery)
	var returned uint32
	err := windows.DeviceIoControl(
		windows.Handle(file.Fd()),
		windows.FSCTL_QUERY_ALLOCATED_RANGES,
		(*byte)(unsafe.Pointer(&query)),
		uint32(unsafe.Sizeof(query)),
		(*byte)(unsafe.Pointer(&ranges[0])),
		uint32(len(ranges))*uint32(unsafe.Sizeof(query)),
		&returned,
		nil,
	)
	more := errors.Is(err, windows.ERROR_MORE_DATA)
	if err != nil && !more {
		return nil, false, fmt.Errorf("list the allocated ranges of %s: %w", file.Name(), err)
	}
	found := ranges[:returned/uint32(unsafe.Sizeof(query))]
	if more && len(found) == 0 {
		return nil, false, fmt.Errorf("list the allocated ranges of %s: no range was returned", file.Name())
	}
	return found, more, nil
}

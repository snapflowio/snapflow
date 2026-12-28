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
	"unsafe"

	"golang.org/x/sys/windows"
)

const fileIdentifierBytes = 16

type Allocation struct {
	Bytes int64
	Size  int64
	Links uint32
	File  FileIdentity
}

type FileIdentity struct {
	volume uint64
	file   [fileIdentifierBytes]byte
}

type standardInformation struct {
	allocationSize int64
	endOfFile      int64
	numberOfLinks  uint32
	deletePending  bool
	directory      bool
}

func InspectAllocation(path string) (_ Allocation, returnErr error) {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return Allocation{}, fmt.Errorf("encode %s: %w", path, err)
	}
	handle, err := windows.CreateFile(name, windows.FILE_READ_ATTRIBUTES, shareAll, nil, windows.OPEN_EXISTING, windows.FILE_FLAG_BACKUP_SEMANTICS|windows.FILE_FLAG_OPEN_REPARSE_POINT, 0)
	if err != nil {
		return Allocation{}, fmt.Errorf("open %s: %w", path, err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(handle)) }()
	var standard standardInformation
	if err := windows.GetFileInformationByHandleEx(handle, windows.FileStandardInfo, (*byte)(unsafe.Pointer(&standard)), uint32(unsafe.Sizeof(standard))); err != nil {
		return Allocation{}, fmt.Errorf("read the size of %s: %w", path, err)
	}
	allocation := Allocation{Bytes: standard.allocationSize, Size: standard.endOfFile, Links: standard.numberOfLinks}
	if err := windows.GetFileInformationByHandleEx(handle, windows.FileIdInfo, (*byte)(unsafe.Pointer(&allocation.File)), uint32(unsafe.Sizeof(allocation.File))); err != nil {
		return Allocation{}, fmt.Errorf("read the identity of %s: %w", path, err)
	}
	return allocation, nil
}

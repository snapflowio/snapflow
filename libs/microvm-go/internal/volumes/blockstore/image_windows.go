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

package blockstore

import (
	"errors"
	"fmt"
	"os"
	"unsafe"

	"golang.org/x/sys/windows"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
)

const ErrCrossDevice = windows.ERROR_NOT_SAME_DEVICE

func ImageBytes(path string) (int64, error) {
	return hcs.DiskBytes(path)
}

func releaseImage(path string) error {
	if err := hcs.RemoveDiskFooter(path); err != nil {
		return err
	}
	return fileio.SyncPaths(path)
}

func swapIntoPlace(staging, current string) error {
	return os.Rename(staging, current)
}

func preallocate(path string, sizeBytes int64) (returnErr error) {
	file, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		return fmt.Errorf("open volume image for preallocation: %w", err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(file, "preallocated volume image"))
	}()
	info, err := file.Stat()
	if err != nil {
		return fmt.Errorf("inspect volume image for preallocation: %w", err)
	}
	if err := fileio.ClearSparse(file); err != nil {
		return fmt.Errorf("reserve the holes of the volume image: %w", err)
	}
	allocation := max(sizeBytes, info.Size())
	if err := windows.SetFileInformationByHandle(
		windows.Handle(file.Fd()),
		windows.FileAllocationInfo,
		(*byte)(unsafe.Pointer(&allocation)),
		uint32(unsafe.Sizeof(allocation)),
	); err != nil {
		return fmt.Errorf("preallocate volume image: %w", err)
	}
	return nil
}

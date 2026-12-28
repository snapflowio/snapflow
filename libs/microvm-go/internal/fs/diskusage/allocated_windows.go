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

package diskusage

import (
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"golang.org/x/sys/windows"
)

type fileIdentity = fileio.FileIdentity

func Available(path string) (uint64, error) {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return 0, err
	}
	var available uint64
	if err := windows.GetDiskFreeSpaceEx(name, &available, nil, nil); err != nil {
		return 0, err
	}
	return available, nil
}

func allocatedBytesOnce(path string, seen map[fileIdentity]struct{}) int64 {
	allocation, err := fileio.InspectAllocation(path)
	if err != nil {
		return 0
	}
	if allocation.Links > 1 {
		if _, exists := seen[allocation.File]; exists {
			return 0
		}
		seen[allocation.File] = struct{}{}
	}
	return allocation.Bytes
}

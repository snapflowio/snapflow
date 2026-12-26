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

	"golang.org/x/sys/windows"
)

func FilesystemSpace(directory string) (available, total uint64, err error) {
	path, err := windows.UTF16PtrFromString(directory)
	if err != nil {
		return 0, 0, fmt.Errorf("encode %s: %w", directory, err)
	}
	if err := windows.GetDiskFreeSpaceEx(path, &available, &total, nil); err != nil {
		return 0, 0, fmt.Errorf("read the free space of %s: %w", directory, err)
	}
	return available, total, nil
}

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

	"golang.org/x/sys/windows"
)

const shareAll = windows.FILE_SHARE_READ | windows.FILE_SHARE_WRITE | windows.FILE_SHARE_DELETE

func groupByFilesystem(paths []string) ([][]string, error) {
	groups := make([][]string, len(paths))
	for index, path := range paths {
		groups[index] = []string{path}
	}
	return groups, nil
}

func syncFilesystem(directory string) error {
	return syncPath(directory)
}

func syncPath(path string) (returnErr error) {
	name, err := windows.UTF16PtrFromString(path)
	if err != nil {
		return fmt.Errorf("encode %s for sync: %w", path, err)
	}
	handle, err := windows.CreateFile(name, windows.GENERIC_WRITE, shareAll, nil, windows.OPEN_EXISTING, windows.FILE_FLAG_BACKUP_SEMANTICS, 0)
	if err != nil {
		return fmt.Errorf("open %s for sync: %w", path, err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseHandle(handle)) }()
	if err := windows.FlushFileBuffers(handle); err != nil {
		return fmt.Errorf("sync %s: %w", path, err)
	}
	return nil
}

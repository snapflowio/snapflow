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

//go:build linux

package blockstore

import (
	"errors"
	"os"

	"golang.org/x/sys/unix"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const ErrCrossDevice = unix.EXDEV

func ImageBytes(path string) (int64, error) {
	info, err := os.Stat(path)
	if err != nil {
		return 0, err
	}
	return info.Size(), nil
}

func releaseImage(path string) error {
	return fileio.SyncPaths(path)
}

func swapIntoPlace(staging, current string) error {
	err := unix.Renameat2(unix.AT_FDCWD, staging, unix.AT_FDCWD, current, unix.RENAME_EXCHANGE)
	if errors.Is(err, unix.ENOENT) {
		if _, statErr := os.Lstat(current); errors.Is(statErr, os.ErrNotExist) {
			return os.Rename(staging, current)
		}
	}
	return err
}

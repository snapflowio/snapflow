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

//go:build unix

package templates

import (
	"errors"
	"fmt"
	"os"
	"syscall"
)

const soleLink = 1

func fileInode(info os.FileInfo) (uint64, error) {
	stat, err := fileStat(info)
	if err != nil {
		return 0, err
	}
	return stat.Ino, nil
}

func linkCount(path string) (uint64, error) {
	info, err := os.Lstat(path)
	if err != nil {
		return 0, fmt.Errorf("inspect %s: %w", path, err)
	}
	stat, err := fileStat(info)
	if err != nil {
		return 0, err
	}
	return uint64(stat.Nlink), nil
}

func fileStat(info os.FileInfo) (*syscall.Stat_t, error) {
	stat, ok := info.Sys().(*syscall.Stat_t)
	if !ok {
		return nil, errors.New("file system identity is unavailable")
	}
	return stat, nil
}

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

package guestlog

import (
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const trimUnitBytes = 64 << 10

func Trim(path string, maxBytes, keepBytes int64) (returnErr error) {
	allocation, err := fileio.InspectAllocation(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if allocation.Bytes <= maxBytes || allocation.Size <= keepBytes {
		return nil
	}
	length := (allocation.Size - keepBytes) / trimUnitBytes * trimUnitBytes
	if length <= 0 {
		return nil
	}
	file, err := os.OpenFile(path, os.O_RDWR, 0)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("open log %s: %w", path, err)
	}
	defer func() { returnErr = errors.Join(returnErr, file.Close()) }()
	return fileio.ReleaseRange(file, 0, length)
}

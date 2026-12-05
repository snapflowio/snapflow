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

package admission

import (
	"fmt"
	"os"
	"runtime"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fileio"
	"golang.org/x/sys/unix"
)

const (
	minimumDiskReserveBytes = 10 * microvm.BytesPerGiB
	diskReservePercent      = 10
)

func DetectCapacity(dataDir string) (Resources, error) {
	if strings.TrimSpace(dataDir) == "" {
		return Resources{}, fmt.Errorf("data directory is required")
	}
	if err := os.MkdirAll(dataDir, fileio.SharedDirectory); err != nil {
		return Resources{}, err
	}
	memoryBytes, err := TotalMemory()
	if err != nil {
		return Resources{}, err
	}
	var disk unix.Statfs_t
	if err := unix.Statfs(dataDir, &disk); err != nil {
		return Resources{}, err
	}
	diskBytes := admittableDiskBytes(uint64(disk.Bavail)*uint64(disk.Bsize), uint64(disk.Blocks)*uint64(disk.Bsize))
	return Resources{CPUVCPUs: int64(runtime.NumCPU()), MemoryMiB: admittableMemoryMiB(memoryBytes), DiskGiB: maxOneGiB(diskBytes)}, nil
}

func admittableDiskBytes(availableBytes, filesystemBytes uint64) uint64 {
	reserve := max(minimumDiskReserveBytes, filesystemBytes*diskReservePercent/percent)
	if availableBytes <= reserve {
		return 0
	}
	return availableBytes - reserve
}

func maxOneGiB(bytes uint64) int64 {
	value := int64(bytes / microvm.BytesPerGiB)
	if value < 1 {
		return 1
	}
	return value
}

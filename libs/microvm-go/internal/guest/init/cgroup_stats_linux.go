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

package guestinit

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	cgroupCPUStatFile       = "cpu.stat"
	cgroupCPUUsageField     = "usage_usec"
	cgroupMemoryCurrentFile = "memory.current"
	cgroupMemoryMaxFile     = "memory.max"
	cgroupMemoryStatFile    = "memory.stat"
	cgroupInactiveFileField = "inactive_file"
	cgroupIOStatFile        = "io.stat"
	cgroupPidsCurrentFile   = "pids.current"
	cgroupUnlimitedValue    = "max"
	ioReadBytesKey          = "rbytes"
	ioWriteBytesKey         = "wbytes"
	ioFieldSeparator        = "="
	counterBase             = 10
	counterBits             = 64
)

type cgroupUsage struct {
	cpuMicros   uint64
	memory      uint64
	memoryLimit uint64
	blockRead   uint64
	blockWrite  uint64
	pids        uint64
}

func (group cgroup) usage(memoryTotal uint64) (cgroupUsage, error) {
	cpuMicros, err := group.counterField(cgroupCPUStatFile, cgroupCPUUsageField)
	if err != nil {
		return cgroupUsage{}, err
	}
	memory, err := group.workingSet()
	if err != nil {
		return cgroupUsage{}, err
	}
	memoryLimit, err := group.memoryLimit(memoryTotal)
	if err != nil {
		return cgroupUsage{}, err
	}
	blockRead, blockWrite, err := group.blockIO()
	if err != nil {
		return cgroupUsage{}, err
	}
	pids, err := optionalCounter(group.counter(cgroupPidsCurrentFile))
	if err != nil {
		return cgroupUsage{}, err
	}
	return cgroupUsage{
		cpuMicros: cpuMicros, memory: memory, memoryLimit: memoryLimit,
		blockRead: blockRead, blockWrite: blockWrite, pids: pids,
	}, nil
}

func (group cgroup) workingSet() (uint64, error) {
	current, err := group.counter(cgroupMemoryCurrentFile)
	if err != nil {
		return 0, err
	}
	inactive, err := optionalCounter(group.counterField(cgroupMemoryStatFile, cgroupInactiveFileField))
	if err != nil {
		return 0, err
	}
	if inactive > current {
		return 0, nil
	}
	return current - inactive, nil
}

func (group cgroup) memoryLimit(memoryTotal uint64) (uint64, error) {
	value, err := group.read(cgroupMemoryMaxFile)
	if err != nil {
		return 0, err
	}
	if value == cgroupUnlimitedValue {
		return memoryTotal, nil
	}
	limit, err := parseCounter(value)
	if err != nil {
		return 0, fmt.Errorf("parse %s of cgroup %s: %w", cgroupMemoryMaxFile, group, err)
	}
	return min(limit, memoryTotal), nil
}

func (group cgroup) blockIO() (uint64, uint64, error) {
	value, err := group.read(cgroupIOStatFile)
	if errors.Is(err, fs.ErrNotExist) {
		return 0, 0, nil
	}
	if err != nil {
		return 0, 0, err
	}
	totals := map[string]uint64{ioReadBytesKey: 0, ioWriteBytesKey: 0}
	for _, field := range strings.Fields(value) {
		key, number, found := strings.Cut(field, ioFieldSeparator)
		if _, tracked := totals[key]; !found || !tracked {
			continue
		}
		parsed, err := parseCounter(number)
		if err != nil {
			return 0, 0, fmt.Errorf("parse %s of cgroup %s: %w", cgroupIOStatFile, group, err)
		}
		totals[key] += parsed
	}
	return totals[ioReadBytesKey], totals[ioWriteBytesKey], nil
}

func (group cgroup) counterField(file, name string) (uint64, error) {
	value, err := group.field(file, name)
	if err != nil {
		return 0, err
	}
	counter, err := parseCounter(value)
	if err != nil {
		return 0, fmt.Errorf("parse %s of cgroup %s: %w", name, group, err)
	}
	return counter, nil
}

func (group cgroup) counter(file string) (uint64, error) {
	value, err := group.read(file)
	if err != nil {
		return 0, err
	}
	counter, err := parseCounter(value)
	if err != nil {
		return 0, fmt.Errorf("parse %s of cgroup %s: %w", file, group, err)
	}
	return counter, nil
}

func (group cgroup) read(file string) (string, error) {
	path := filepath.Join(string(group), file)
	data, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("read %s: %w", path, err)
	}
	return strings.TrimSpace(string(data)), nil
}

func optionalCounter(value uint64, err error) (uint64, error) {
	if errors.Is(err, fs.ErrNotExist) {
		return 0, nil
	}
	return value, err
}

func parseCounter(value string) (uint64, error) {
	counter, err := strconv.ParseUint(strings.TrimSpace(value), counterBase, counterBits)
	if err != nil {
		return 0, fmt.Errorf("parse counter %q: %w", value, err)
	}
	return counter, nil
}

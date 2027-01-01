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

package jail

import (
	"fmt"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	cgroupProcessesFile = "cgroup.procs"
	cgroupMountRoot     = "/sys/fs/cgroup"
	cgroupRootPath      = "/"
	counterBase         = 10
	counterBits         = 64
)

func scopeCgroup(pid int) (string, error) {
	cgroup, err := processCgroup(pid)
	if err != nil {
		return "", err
	}
	for !strings.HasPrefix(path.Base(cgroup), scopePrefix) {
		if cgroup == cgroupRootPath || cgroup == "" {
			return "", fmt.Errorf("process %d is not inside a microVM scope", pid)
		}
		cgroup = path.Dir(cgroup)
	}
	return filepath.Join(cgroupMountRoot, cgroup), nil
}

func readCounter(file, key string) (uint64, error) {
	data, err := os.ReadFile(file)
	if err != nil {
		return 0, fmt.Errorf("read cgroup counters: %w", err)
	}
	for line := range strings.Lines(string(data)) {
		name, value, found := strings.Cut(strings.TrimSpace(line), " ")
		if !found || name != key {
			continue
		}
		count, err := strconv.ParseUint(value, counterBase, counterBits)
		if err != nil {
			return 0, fmt.Errorf("parse %s in %s: %w", key, file, err)
		}
		return count, nil
	}
	return 0, fmt.Errorf("%s has no %s", file, key)
}

func ScopeProcesses(pid int) ([]int, error) {
	scope, err := scopeCgroup(pid)
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(filepath.Join(scope, cgroupProcessesFile))
	if err != nil {
		return nil, fmt.Errorf("list the processes of the scope: %w", err)
	}
	var processes []int
	for field := range strings.FieldsSeq(string(data)) {
		process, err := strconv.Atoi(field)
		if err != nil {
			return nil, fmt.Errorf("parse the process %q: %w", field, err)
		}
		processes = append(processes, process)
	}
	return processes, nil
}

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
	"fmt"
	"os"
	"strconv"
	"strings"
	"syscall"
)

const (
	commandNotExecutableExitCode = 126
	commandNotFoundExitCode      = 127
	signalExitCodeBase           = 128
	killedExitCode               = signalExitCodeBase + int(syscall.SIGKILL)
	virtualMemoryStatisticsPath  = "/proc/vmstat"
	oomKillStatistic             = "oom_kill"
)

func describeExitCode(code int) string {
	switch {
	case code == 0:
		return "success"
	case code == commandNotExecutableExitCode:
		return "permission denied (command not executable)"
	case code == commandNotFoundExitCode:
		return "command not found"
	case code > signalExitCodeBase:
		signal := syscall.Signal(code - signalExitCodeBase)
		return fmt.Sprintf("killed by signal %d (%s)", code-signalExitCodeBase, signal.String())
	default:
		return fmt.Sprintf("exit code %d", code)
	}
}

type oomKillBaseline struct {
	count    uint64
	readable bool
}

func recordOOMKillBaseline() oomKillBaseline {
	count, err := readOOMKillCount()
	if err != nil {
		Log("read OOM kill baseline: %v", err)
		return oomKillBaseline{}
	}
	return oomKillBaseline{count: count, readable: true}
}

func (baseline oomKillBaseline) killedSince() bool {
	if !baseline.readable {
		return false
	}
	count, err := readOOMKillCount()
	if err != nil {
		Log("read OOM kill count: %v", err)
		return false
	}
	return count > baseline.count
}

func readOOMKillCount() (uint64, error) {
	data, err := os.ReadFile(virtualMemoryStatisticsPath)
	if err != nil {
		return 0, fmt.Errorf("read %s: %w", virtualMemoryStatisticsPath, err)
	}
	for line := range strings.Lines(string(data)) {
		name, value, found := strings.Cut(strings.TrimSpace(line), " ")
		if !found || name != oomKillStatistic {
			continue
		}
		count, err := strconv.ParseUint(value, 10, 64)
		if err != nil {
			return 0, fmt.Errorf("parse %s %s: %w", virtualMemoryStatisticsPath, oomKillStatistic, err)
		}
		return count, nil
	}
	return 0, fmt.Errorf("%s has no %s counter", virtualMemoryStatisticsPath, oomKillStatistic)
}

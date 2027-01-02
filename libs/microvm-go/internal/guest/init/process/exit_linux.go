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

package process

import (
	"cmp"
	"fmt"
	"strconv"
	"strings"
	"syscall"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"golang.org/x/sys/unix"
)

const (
	ContainerSetupExitCode       = 125
	CommandNotExecutableExitCode = 126
	CommandNotFoundExitCode      = 127
	signalExitCodeBase           = 128
	minimumRealtimeSignal        = 34
	maximumSignalNumber          = 64
	KilledExitCode               = signalExitCodeBase + int(syscall.SIGKILL)
)

func DescribeExitCode(code int) string {
	switch {
	case code == 0:
		return "success"
	case code == ContainerSetupExitCode:
		return "the container could not be set up"
	case code == CommandNotExecutableExitCode:
		return "permission denied (command not executable)"
	case code == CommandNotFoundExitCode:
		return "command not found"
	case ExitSignalName(code) != "":
		return fmt.Sprintf("killed by signal %d (%s)", code-signalExitCodeBase, ExitSignalName(code))
	default:
		return fmt.Sprintf("exit code %d", code)
	}
}

func ExitSignalName(code int) string {
	if code <= signalExitCodeBase || code > signalExitCodeBase+maximumSignalNumber {
		return ""
	}
	return unix.SignalName(syscall.Signal(code - signalExitCodeBase))
}

func StopSignalNumber(name string) (syscall.Signal, error) {
	signal := unix.SignalNum(name)
	if number, err := strconv.Atoi(name); err == nil {
		signal = syscall.Signal(number)
	}
	for base, first := range map[string]int{"SIGRTMIN": minimumRealtimeSignal, "SIGRTMAX": maximumSignalNumber} {
		offset, found := strings.CutPrefix(name, base)
		if !found {
			continue
		}
		distance, err := strconv.Atoi(cmp.Or(offset, "0"))
		if err != nil {
			return 0, fmt.Errorf("unknown stop signal %q", name)
		}
		signal = syscall.Signal(first + distance)
	}
	if signal < 1 || signal > maximumSignalNumber {
		return 0, fmt.Errorf("unknown stop signal %q", name)
	}
	return signal, nil
}

type OOMKillBaseline struct {
	group    cgroup.Group
	count    uint64
	readable bool
}

func RecordOOMKillBaseline(group cgroup.Group) OOMKillBaseline {
	count, err := group.OOMKills()
	if err != nil {
		logging.Log("read workload OOM kill baseline: %v", err)
		return OOMKillBaseline{group: group}
	}
	return OOMKillBaseline{group: group, count: count, readable: true}
}

func (baseline OOMKillBaseline) KilledSince() bool {
	if !baseline.readable {
		return false
	}
	count, err := baseline.group.OOMKills()
	if err != nil {
		logging.Log("read workload OOM kill count: %v", err)
		return false
	}
	return count > baseline.count
}

type WorkloadExitFacts struct {
	Code             int
	WaitErr          error
	Stopping         bool
	Forced           bool
	KilledAfterGrace bool
	PostStartErr     error
	LivenessErr      error
	OOMKilled        bool
}

func ClassifyWorkloadExit(facts WorkloadExitFacts) (guest.TerminationReason, string) {
	message := DescribeExitCode(facts.Code)
	switch {
	case facts.Forced:
		return guest.TerminationForceStopped, message
	case facts.KilledAfterGrace:
		return guest.TerminationKilledAfterGrace, "the stop grace period expired; " + message
	case facts.Stopping:
		return guest.TerminationGracefulStopped, message
	case facts.WaitErr != nil:
		return guest.TerminationFailed, "exit status unavailable: " + facts.WaitErr.Error()
	case facts.PostStartErr != nil:
		return guest.TerminationFailed, "postStart hook failed: " + facts.PostStartErr.Error()
	case facts.LivenessErr != nil:
		return guest.TerminationFailed, "liveness probe failed: " + facts.LivenessErr.Error()
	case facts.Code == KilledExitCode && facts.OOMKilled:
		return guest.TerminationOOMKilled, message + " - out of memory"
	case facts.Code == 0:
		return guest.TerminationCompleted, message
	default:
		return guest.TerminationFailed, message
	}
}

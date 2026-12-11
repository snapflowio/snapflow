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
	"os/exec"
	"syscall"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guestlog"
	"golang.org/x/sys/unix"
)

const (
	commandNotExecutableExitCode = 126
	commandNotFoundExitCode      = 127
	signalExitCodeBase           = 128
	maximumSignalNumber          = 64
	killedExitCode               = signalExitCodeBase + int(syscall.SIGKILL)
)

func describeExitCode(code int) string {
	switch {
	case code == 0:
		return "success"
	case code == commandNotExecutableExitCode:
		return "permission denied (command not executable)"
	case code == commandNotFoundExitCode:
		return "command not found"
	case exitSignalName(code) != "":
		return fmt.Sprintf("killed by signal %d (%s)", code-signalExitCodeBase, exitSignalName(code))
	default:
		return fmt.Sprintf("exit code %d", code)
	}
}

func exitSignalName(code int) string {
	if code <= signalExitCodeBase || code > signalExitCodeBase+maximumSignalNumber {
		return ""
	}
	return unix.SignalName(syscall.Signal(code - signalExitCodeBase))
}

func stopSignalNumber(name string) (syscall.Signal, error) {
	signal := unix.SignalNum(name)
	if signal == 0 {
		return 0, fmt.Errorf("unknown stop signal %q", name)
	}
	return signal, nil
}

type oomKillBaseline struct {
	count    uint64
	readable bool
}

func recordOOMKillBaseline() oomKillBaseline {
	count, err := workloadCgroup.oomKills()
	if err != nil {
		Log("read workload OOM kill baseline: %v", err)
		return oomKillBaseline{}
	}
	return oomKillBaseline{count: count, readable: true}
}

func (baseline oomKillBaseline) killedSince() bool {
	if !baseline.readable {
		return false
	}
	count, err := workloadCgroup.oomKills()
	if err != nil {
		Log("read workload OOM kill count: %v", err)
		return false
	}
	return count > baseline.count
}

type workloadStartError struct {
	cause error
}

func (e *workloadStartError) Error() string {
	return e.cause.Error()
}

func (e *workloadStartError) Unwrap() error {
	return e.cause
}

func (e *workloadStartError) exitRecord(generationID string, restarts int) guestlog.Exit {
	code := commandNotExecutableExitCode
	if errors.Is(e.cause, exec.ErrNotFound) || errors.Is(e.cause, fs.ErrNotExist) {
		code = commandNotFoundExitCode
	}
	return guestlog.Exit{
		Code:         code,
		GenerationID: generationID,
		Message:      describeExitCode(code) + ": " + e.cause.Error(),
		Reason:       guest.TerminationFailed,
		Restarts:     restarts,
	}
}

type workloadExitFacts struct {
	code             int
	waitErr          error
	stopping         bool
	forced           bool
	killedAfterGrace bool
	postStartErr     error
	oomKilled        bool
}

func classifyWorkloadExit(facts workloadExitFacts) (guest.TerminationReason, string) {
	message := describeExitCode(facts.code)
	switch {
	case facts.forced:
		return guest.TerminationForceStopped, message
	case facts.killedAfterGrace:
		return guest.TerminationKilledAfterGrace, "the stop grace period expired; " + message
	case facts.stopping:
		return guest.TerminationGracefulStopped, message
	case facts.waitErr != nil:
		return guest.TerminationFailed, "exit status unavailable: " + facts.waitErr.Error()
	case facts.postStartErr != nil:
		return guest.TerminationFailed, "postStart hook failed: " + facts.postStartErr.Error()
	case facts.code == killedExitCode && facts.oomKilled:
		return guest.TerminationOOMKilled, message + " - out of memory"
	case facts.code == 0:
		return guest.TerminationCompleted, message
	default:
		return guest.TerminationFailed, message
	}
}

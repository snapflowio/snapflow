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
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"sync"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	processRestartMinimum       = time.Second
	processRestartMaximum       = 30 * time.Second
	processStableUptime         = 30 * time.Second
	processTerminationTimeout   = 10 * time.Second
	processRestartBackoffFactor = 2
)

type processSpec struct {
	name         string
	path         string
	args         []string
	env          []string
	socket       string
	launch       func() (*exec.Cmd, error)
	afterRestart func(context.Context) error
}

type processSupervisor struct {
	spec     processSpec
	children *childReaper
	cancel   context.CancelFunc
	done     chan struct{}

	mu      sync.Mutex
	command *exec.Cmd
}

func startProcessSupervisor(spec processSpec, children *childReaper) (*processSupervisor, error) {
	if spec.name == "" || (spec.path == "" && spec.launch == nil) {
		return nil, fmt.Errorf("supervised process name and command are required")
	}
	ctx, cancel := context.WithCancel(context.Background())
	supervisor := &processSupervisor{spec: spec, children: children, cancel: cancel, done: make(chan struct{})}
	command, err := supervisor.start(ctx)
	if err != nil {
		cancel()
		return nil, err
	}
	supervisor.command = command
	go supervisor.run(ctx, command)
	return supervisor, nil
}

func (supervisor *processSupervisor) start(ctx context.Context) (*exec.Cmd, error) {
	if supervisor.spec.socket != "" {
		if err := os.Remove(supervisor.spec.socket); err != nil && !errors.Is(err, os.ErrNotExist) {
			return nil, fmt.Errorf("remove stale %s socket: %w", supervisor.spec.name, err)
		}
	}
	launch := supervisor.spec.launch
	if launch == nil {
		launch = func() (*exec.Cmd, error) { return supervisor.launchCommand(ctx) }
	}
	command, err := launch()
	if err != nil {
		return nil, fmt.Errorf("start %s: %w", supervisor.spec.name, err)
	}
	logging.Log("%s started pid=%d", supervisor.spec.name, command.Process.Pid)
	return command, nil
}

func (supervisor *processSupervisor) launchCommand(ctx context.Context) (*exec.Cmd, error) {
	command := exec.CommandContext(context.WithoutCancel(ctx), supervisor.spec.path, supervisor.spec.args...)
	command.Env = supervisor.spec.env
	command.Stdout = os.Stdout
	command.Stderr = os.Stderr
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	if err := supervisor.children.start(command); err != nil {
		return nil, err
	}
	return command, nil
}

func (supervisor *processSupervisor) run(ctx context.Context, command *exec.Cmd) {
	defer close(supervisor.done)
	retryDelay := processRestartMinimum
	ended := context.CancelFunc(func() {})
	for {
		startedAt := time.Now()
		exitCode, err := supervisor.children.wait(command)
		ended()
		supervisor.release(command)
		if ctx.Err() != nil {
			return
		}
		logging.Log("%s exited unexpectedly code=%d: %v", supervisor.spec.name, exitCode, err)
		if time.Since(startedAt) >= processStableUptime {
			retryDelay = processRestartMinimum
		}
		var restarted bool
		command, retryDelay, restarted = supervisor.restart(ctx, retryDelay)
		if !restarted {
			return
		}
		lifetime, cancel := context.WithCancel(ctx)
		ended = cancel
		go supervisor.reconfigure(lifetime, command)
	}
}

func (supervisor *processSupervisor) release(command *exec.Cmd) {
	supervisor.mu.Lock()
	defer supervisor.mu.Unlock()
	if supervisor.command == command {
		supervisor.command = nil
	}
}

func (supervisor *processSupervisor) restart(ctx context.Context, retryDelay time.Duration) (*exec.Cmd, time.Duration, bool) {
	for {
		if !sleepContext(ctx, retryDelay) {
			return nil, retryDelay, false
		}
		retryDelay = nextProcessRestartDelay(retryDelay)
		command, err := supervisor.respawn(ctx)
		if err == nil {
			return command, retryDelay, true
		}
		if ctx.Err() != nil {
			return nil, retryDelay, false
		}
		logging.Log("%s restart failed; retrying in %s: %v", supervisor.spec.name, retryDelay, err)
	}
}

func (supervisor *processSupervisor) respawn(ctx context.Context) (*exec.Cmd, error) {
	supervisor.mu.Lock()
	defer supervisor.mu.Unlock()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	command, err := supervisor.start(ctx)
	if err != nil {
		return nil, err
	}
	supervisor.command = command
	return command, nil
}

func (supervisor *processSupervisor) reconfigure(ctx context.Context, command *exec.Cmd) {
	if supervisor.spec.afterRestart == nil {
		return
	}
	restartErr := supervisor.spec.afterRestart(ctx)
	if restartErr == nil || ctx.Err() != nil {
		return
	}
	logging.Log("%s restart configuration failed; restarting again: %v", supervisor.spec.name, restartErr)
	if err := signalLiveProcessGroup(command.Process.Pid, syscall.SIGTERM); err != nil {
		logging.Log("%s could not be stopped after a failed restart configuration: %v", supervisor.spec.name, err)
	}
}

func (supervisor *processSupervisor) halt() *exec.Cmd {
	supervisor.cancel()
	supervisor.mu.Lock()
	defer supervisor.mu.Unlock()
	return supervisor.command
}

func (supervisor *processSupervisor) Stop() error {
	command := supervisor.halt()
	if command == nil {
		<-supervisor.done
		return nil
	}
	_, err := terminateProcessGroup(command.Process.Pid, supervisor.done, supervisor.spec.name)
	return err
}

func terminateProcessGroup[T any](pid int, exited <-chan T, description string) (T, error) {
	var none T
	if err := signalLiveProcessGroup(pid, syscall.SIGTERM); err != nil {
		return none, fmt.Errorf("terminate %s: %w", description, err)
	}
	timer := time.NewTimer(processTerminationTimeout)
	defer timer.Stop()
	select {
	case result := <-exited:
		return result, nil
	case <-timer.C:
	}
	if err := signalLiveProcessGroup(pid, syscall.SIGKILL); err != nil {
		return none, fmt.Errorf("kill %s after shutdown timeout: %w", description, err)
	}
	return <-exited, fmt.Errorf("%s required forced termination", description)
}

func signalLiveProcessGroup(pid int, signal syscall.Signal) error {
	err := signalProcessGroup(pid, signal)
	if errors.Is(err, os.ErrProcessDone) || errors.Is(err, syscall.ESRCH) {
		return nil
	}
	return err
}

func signalProcessGroup(pid int, signal syscall.Signal) error {
	if pid <= 0 {
		return fmt.Errorf("invalid process id %d", pid)
	}
	return syscall.Kill(-pid, signal)
}

func nextProcessRestartDelay(current time.Duration) time.Duration {
	return min(current*processRestartBackoffFactor, processRestartMaximum)
}

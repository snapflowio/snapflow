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

type Spec struct {
	Name         string
	Path         string
	Args         []string
	Env          []string
	Socket       string
	Launch       func() (*exec.Cmd, error)
	AfterRestart func(context.Context) error
}

type Supervisor struct {
	spec     Spec
	children *Reaper
	cancel   context.CancelFunc
	Done     chan struct{}

	mu      sync.Mutex
	command *exec.Cmd
}

func StartSupervisor(spec Spec, children *Reaper) (*Supervisor, error) {
	if spec.Name == "" || (spec.Path == "" && spec.Launch == nil) {
		return nil, fmt.Errorf("supervised process name and command are required")
	}
	ctx, cancel := context.WithCancel(context.Background())
	supervisor := &Supervisor{spec: spec, children: children, cancel: cancel, Done: make(chan struct{})}
	command, err := supervisor.Start(ctx)
	if err != nil {
		cancel()
		return nil, err
	}
	supervisor.command = command
	go supervisor.Run(ctx, command)
	return supervisor, nil
}

func (supervisor *Supervisor) Start(ctx context.Context) (*exec.Cmd, error) {
	if supervisor.spec.Socket != "" {
		if err := os.Remove(supervisor.spec.Socket); err != nil && !errors.Is(err, os.ErrNotExist) {
			return nil, fmt.Errorf("remove stale %s socket: %w", supervisor.spec.Name, err)
		}
	}
	launch := supervisor.spec.Launch
	if launch == nil {
		launch = func() (*exec.Cmd, error) { return supervisor.launchCommand(ctx) }
	}
	command, err := launch()
	if err != nil {
		return nil, fmt.Errorf("start %s: %w", supervisor.spec.Name, err)
	}
	logging.Log("%s started pid=%d", supervisor.spec.Name, command.Process.Pid)
	return command, nil
}

func (supervisor *Supervisor) launchCommand(ctx context.Context) (*exec.Cmd, error) {
	command := exec.CommandContext(context.WithoutCancel(ctx), supervisor.spec.Path, supervisor.spec.Args...)
	command.Env = supervisor.spec.Env
	command.Stdout = os.Stdout
	command.Stderr = os.Stderr
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	if err := supervisor.children.Start(command); err != nil {
		return nil, err
	}
	return command, nil
}

func (supervisor *Supervisor) Run(ctx context.Context, command *exec.Cmd) {
	defer close(supervisor.Done)
	retryDelay := processRestartMinimum
	ended := context.CancelFunc(func() {})
	for {
		startedAt := time.Now()
		exitCode, err := supervisor.children.Wait(command)
		ended()
		supervisor.Release(command)
		if ctx.Err() != nil {
			return
		}
		logging.Log("%s exited unexpectedly code=%d: %v", supervisor.spec.Name, exitCode, err)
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

func (supervisor *Supervisor) Release(command *exec.Cmd) {
	supervisor.mu.Lock()
	defer supervisor.mu.Unlock()
	if supervisor.command == command {
		supervisor.command = nil
	}
}

func (supervisor *Supervisor) restart(ctx context.Context, retryDelay time.Duration) (*exec.Cmd, time.Duration, bool) {
	for {
		if !SleepContext(ctx, retryDelay) {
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
		logging.Log("%s restart failed; retrying in %s: %v", supervisor.spec.Name, retryDelay, err)
	}
}

func (supervisor *Supervisor) respawn(ctx context.Context) (*exec.Cmd, error) {
	supervisor.mu.Lock()
	defer supervisor.mu.Unlock()
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	command, err := supervisor.Start(ctx)
	if err != nil {
		return nil, err
	}
	supervisor.command = command
	return command, nil
}

func (supervisor *Supervisor) reconfigure(ctx context.Context, command *exec.Cmd) {
	if supervisor.spec.AfterRestart == nil {
		return
	}
	restartErr := supervisor.spec.AfterRestart(ctx)
	if restartErr == nil || ctx.Err() != nil {
		return
	}
	logging.Log("%s restart configuration failed; restarting again: %v", supervisor.spec.Name, restartErr)
	if err := SignalLiveProcessGroup(command.Process.Pid, syscall.SIGTERM); err != nil {
		logging.Log("%s could not be stopped after a failed restart configuration: %v", supervisor.spec.Name, err)
	}
}

func (supervisor *Supervisor) Halt() *exec.Cmd {
	supervisor.cancel()
	supervisor.mu.Lock()
	defer supervisor.mu.Unlock()
	return supervisor.command
}

func (supervisor *Supervisor) Stop() error {
	command := supervisor.Halt()
	if command == nil {
		<-supervisor.Done
		return nil
	}
	_, err := terminateProcessGroup(command.Process.Pid, supervisor.Done, supervisor.spec.Name)
	return err
}

func terminateProcessGroup[T any](pid int, exited <-chan T, description string) (T, error) {
	var none T
	if err := SignalLiveProcessGroup(pid, syscall.SIGTERM); err != nil {
		return none, fmt.Errorf("terminate %s: %w", description, err)
	}
	timer := time.NewTimer(processTerminationTimeout)
	defer timer.Stop()
	select {
	case result := <-exited:
		return result, nil
	case <-timer.C:
	}
	if err := SignalLiveProcessGroup(pid, syscall.SIGKILL); err != nil {
		return none, fmt.Errorf("kill %s after shutdown timeout: %w", description, err)
	}
	return <-exited, fmt.Errorf("%s required forced termination", description)
}

func SignalLiveProcessGroup(pid int, signal syscall.Signal) error {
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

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
	"os/signal"
	"syscall"
	"time"
)

type workloadRun struct {
	command      *exec.Cmd
	startedAt    time.Time
	oomKills     oomKillBaseline
	exited       chan struct{}
	exitCode     int
	waitErr      error
	postStartErr error
	cancel       context.CancelFunc
}

func (s *workloadSupervisor) startRun(ctx context.Context, config workloadConfig, output *workloadLog) (*workloadRun, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.stopping {
		return nil, nil
	}
	clearWorkloadReadiness()
	readiness := workloadReadiness(config.spec)
	matcher, err := newLogPatternMatcher(readiness)
	if err != nil {
		return nil, err
	}
	command := exec.CommandContext(context.WithoutCancel(ctx), config.args[0], config.args[1:]...)
	command.Dir = config.dir
	command.Env = config.env
	command.SysProcAttr = workloadProcessAttributes(config.identity)
	command.Stdout = output.stdout(matcher.writers()...)
	command.Stderr = output.stderr(matcher.writers()...)
	command.WaitDelay = workloadOutputDrainDelay
	oomKills := recordOOMKillBaseline()
	if err := s.startInCgroup(command, workloadCgroup); err != nil {
		return nil, fmt.Errorf("start workload: %w", err)
	}
	runContext, cancel := context.WithCancel(context.WithoutCancel(ctx))
	run := &workloadRun{
		command:   command,
		startedAt: time.Now(),
		oomKills:  oomKills,
		exited:    make(chan struct{}),
		cancel:    cancel,
	}
	s.run = run
	go run.wait(s.children)
	Log("workload started pid=%d: %v", command.Process.Pid, config.args)
	if config.spec != nil && config.spec.PostStart != nil {
		go s.runPostStart(runContext, config, run, output)
	}
	if readiness == nil {
		markWorkloadReady(runContext, run.startedAt, output)
	} else {
		go s.watchReadiness(runContext, config, *readiness, matcher, output)
	}
	return run, nil
}

func (s *workloadSupervisor) startInCgroup(command *exec.Cmd, group cgroup) error {
	directory, err := group.open()
	if err != nil {
		return err
	}
	if command.SysProcAttr == nil {
		command.SysProcAttr = &syscall.SysProcAttr{}
	}
	command.SysProcAttr.UseCgroupFD = true
	command.SysProcAttr.CgroupFD = int(directory.Fd())
	var startErr error
	if err := s.children.start(command); err != nil {
		startErr = &workloadStartError{cause: err}
	}
	if err := directory.Close(); err != nil {
		return errors.Join(startErr, fmt.Errorf("close cgroup %s: %w", group, err))
	}
	return startErr
}

func (run *workloadRun) wait(children *childReaper) {
	run.exitCode, run.waitErr = children.wait(run.command)
	if err := workloadCgroup.kill(); err != nil {
		Log("kill processes left in the workload cgroup after the main process exited: %v", err)
	}
	run.cancel()
	close(run.exited)
}

func (run *workloadRun) signal(signal syscall.Signal) error {
	err := run.command.Process.Signal(signal)
	if errors.Is(err, os.ErrProcessDone) || errors.Is(err, syscall.ESRCH) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("signal workload process %d: %w", run.command.Process.Pid, err)
	}
	return nil
}

func (run *workloadRun) hasExited() bool {
	select {
	case <-run.exited:
		return true
	default:
		return false
	}
}

func (s *workloadSupervisor) awaitRun(ctx context.Context, config workloadConfig, run *workloadRun) error {
	signals := make(chan os.Signal, 1)
	signal.Notify(signals, syscall.SIGTERM, syscall.SIGHUP, syscall.SIGQUIT, syscall.SIGINT)
	defer signal.Stop(signals)
	for {
		select {
		case <-run.exited:
			if run.waitErr != nil {
				Log("wait for workload: %v", run.waitErr)
			}
			Log("workload exited code=%d", run.exitCode)
			return nil
		case received := <-signals:
			s.forwardSignal(run, received)
		case <-ctx.Done():
			s.terminate(context.WithoutCancel(ctx), config.spec.StopGrace(), config.stopSignal)
			<-run.exited
			return context.Cause(ctx)
		}
	}
}

func (s *workloadSupervisor) forwardSignal(run *workloadRun, received os.Signal) {
	systemSignal, ok := received.(syscall.Signal)
	if !ok {
		Log("cannot forward unsupported workload signal %v", received)
		return
	}
	if err := run.signal(systemSignal); err != nil {
		Log("forward workload signal %s: %v", received, err)
	}
}

func (s *workloadSupervisor) abortRun(run *workloadRun, cause error) error {
	s.markStopping(true)
	killErr := workloadCgroup.kill()
	<-run.exited
	return errors.Join(cause, killErr)
}

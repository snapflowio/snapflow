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

	"github.com/snapflowio/microvm-go/internal/guestconfig"
	"github.com/snapflowio/microvm-go/internal/guestlog"
)

func runConfiguredWorkload(ctx context.Context, cfg *guestconfig.Boot, workloadEnv []string, children *childReaper, bootStarted, phaseStarted time.Time) (int, bool, error) {
	workload, output, err := startConfiguredWorkload(ctx, cfg, workloadEnv, children)
	if err != nil {
		logBootMilestone(bootStarted, phaseStarted, bootPhaseWorkload, err)
		return 0, false, err
	}
	if err := acknowledgeWorkloadStarted(cfg); err != nil {
		logBootMilestone(bootStarted, phaseStarted, bootPhaseWorkload, err)
		return 0, workload != nil, errors.Join(err, terminateCommand(children, workload, "workload"))
	}
	logBootMilestone(bootStarted, phaseStarted, bootPhaseWorkload, nil)
	return finishConfiguredWorkload(ctx, children, workload, output)
}

func startConfiguredWorkload(ctx context.Context, cfg *guestconfig.Boot, workloadEnv []string, children *childReaper) (*exec.Cmd, *workloadLog, error) {
	args := commandArgs(cfg)
	if len(args) == 0 {
		return nil, nil, nil
	}
	Log("starting workload: %v", args)
	cmd := exec.CommandContext(context.WithoutCancel(ctx), args[0], args[1:]...)
	cmd.Dir = cfg.Workdir
	identity, err := resolveWorkloadIdentity(cfg.OSUser)
	if err != nil {
		return nil, nil, fmt.Errorf("resolve workload user: %w", err)
	}
	cmd.Env = environmentWithHome(workloadEnv, identity.home)
	cmd.SysProcAttr = workloadProcessAttributes(identity)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	output := attachWorkloadLog(cmd)
	if err := children.start(cmd); err != nil {
		output.close()
		return nil, nil, fmt.Errorf("start workload: %w", err)
	}
	return cmd, output, nil
}

func finishConfiguredWorkload(ctx context.Context, children *childReaper, workload *exec.Cmd, output *workloadLog) (int, bool, error) {
	if workload == nil {
		Log("no entrypoint configured; keeping guest components online")
		return 0, false, waitForShutdown(ctx)
	}
	exitCode, err := waitForWorkload(ctx, children, workload)
	output.finish(exitCode)
	return exitCode, true, err
}

func terminateCommand(children *childReaper, command *exec.Cmd, description string) error {
	if command == nil || command.Process == nil {
		return nil
	}
	waitResult := make(chan error, 1)
	go func() {
		exitCode, err := children.wait(command)
		if err == nil {
			Log("%s exited code=%d", description, exitCode)
		}
		waitResult <- err
	}()
	waitErr, err := terminateProcessGroup(command.Process.Pid, waitResult, description)
	if waitErr != nil {
		return errors.Join(err, fmt.Errorf("wait for %s shutdown: %w", description, waitErr))
	}
	return err
}

func waitForWorkload(ctx context.Context, children *childReaper, cmd *exec.Cmd) (int, error) {
	sigCh := make(chan os.Signal, 1)
	signal.Notify(sigCh, syscall.SIGTERM, syscall.SIGHUP, syscall.SIGQUIT, syscall.SIGINT)
	defer signal.Stop(sigCh)
	waitResult := make(chan commandWaitResult, 1)
	go func() {
		exitCode, err := children.wait(cmd)
		waitResult <- commandWaitResult{exitCode: exitCode, err: err}
	}()
	for {
		select {
		case result := <-waitResult:
			if result.err != nil {
				return result.exitCode, fmt.Errorf("wait for workload: %w", result.err)
			}
			Log("workload exited code=%d", result.exitCode)
			return result.exitCode, nil
		case sig := <-sigCh:
			systemSignal, ok := sig.(syscall.Signal)
			if !ok {
				Log("cannot forward unsupported workload signal %v", sig)
				continue
			}
			if err := signalLiveProcessGroup(cmd.Process.Pid, systemSignal); err != nil {
				Log("forward workload signal %s: %v", sig, err)
			}
		case <-ctx.Done():
			return stopWorkloadAfterCancellation(ctx, cmd, waitResult)
		}
	}
}

type commandWaitResult struct {
	exitCode int
	err      error
}

func stopWorkloadAfterCancellation(ctx context.Context, command *exec.Cmd, waitResult <-chan commandWaitResult) (int, error) {
	result, err := terminateProcessGroup(command.Process.Pid, waitResult, "workload")
	return result.exitCode, errors.Join(context.Cause(ctx), err, result.err)
}

func reportWorkloadExit(code int, generationID string, oomKills oomKillBaseline) {
	message := describeExitCode(code)
	if code == killedExitCode && oomKills.killedSince() {
		message += " - OOM"
	}
	Log("%s", guestlog.FormatExit(guestlog.Exit{Code: code, GenerationID: generationID, Message: message}))
}

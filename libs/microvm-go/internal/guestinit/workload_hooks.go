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
	"io"
	"net"
	"net/http"
	"os/exec"
	"strconv"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	hookPostStart         = "postStart"
	hookPreStop           = "preStop"
	hookSavePrepare       = "save prepare"
	hookSaveResume        = "save resume"
	hookOutputDrainDelay  = time.Second
	hookDurationPrecision = time.Millisecond
	loopbackHost          = "127.0.0.1"
	loopbackNetwork       = "tcp"
	loopbackScheme        = "http://"
)

func newHookHTTPClient() *http.Client {
	return &http.Client{
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

func (s *workloadSupervisor) runHook(ctx context.Context, config workloadConfig, name string, hook guest.WorkloadHook, output *workloadLog) error {
	hookContext, cancel := context.WithTimeout(ctx, time.Duration(hook.TimeoutSeconds)*time.Second)
	defer cancel()
	return s.runAction(hookContext, config, name, hook.Action, output)
}

func (s *workloadSupervisor) runAction(ctx context.Context, config workloadConfig, name string, action guest.WorkloadAction, output *workloadLog) error {
	started := time.Now()
	output.annotate("%s hook started (%s)", name, action.Kind)
	err := s.performAction(ctx, config, action, output.stdout(), output.stderr())
	duration := time.Since(started).Round(hookDurationPrecision)
	if err != nil {
		output.annotate("%s hook failed after %s: %v", name, duration, err)
		return fmt.Errorf("%s hook: %w", name, err)
	}
	output.annotate("%s hook succeeded after %s", name, duration)
	return nil
}

func (s *workloadSupervisor) performAction(ctx context.Context, config workloadConfig, action guest.WorkloadAction, stdout, stderr io.Writer) error {
	var err error
	switch action.Kind {
	case guest.WorkloadActionExec:
		err = s.execAction(ctx, config, action.Command, stdout, stderr)
	case guest.WorkloadActionHTTP:
		err = httpAction(ctx, action)
	case guest.WorkloadActionTCP:
		err = tcpAction(ctx, action.Port)
	default:
		err = fmt.Errorf("unsupported workload action %q", action.Kind)
	}
	if ctxErr := ctx.Err(); err != nil && ctxErr != nil {
		return fmt.Errorf("timed out: %w", errors.Join(ctxErr, err))
	}
	return err
}

func (s *workloadSupervisor) execAction(ctx context.Context, config workloadConfig, command []string, stdout, stderr io.Writer) error {
	process := exec.CommandContext(ctx, command[0], command[1:]...)
	process.Dir = config.dir
	process.Env = config.env
	process.SysProcAttr = workloadProcessAttributes(config.identity)
	process.Stdout = stdout
	process.Stderr = stderr
	process.WaitDelay = hookOutputDrainDelay
	process.Cancel = func() error {
		return signalLiveProcessGroup(process.Process.Pid, syscall.SIGKILL)
	}
	if err := s.startInCgroup(process, workloadCgroup); err != nil {
		return fmt.Errorf("start %v: %w", command, err)
	}
	code, err := s.children.wait(process)
	if err != nil {
		return fmt.Errorf("wait for %v: %w", command, err)
	}
	if code != 0 {
		return fmt.Errorf("%v exited with %s", command, describeExitCode(code))
	}
	return nil
}

func httpAction(ctx context.Context, action guest.WorkloadAction) error {
	target := loopbackScheme + net.JoinHostPort(loopbackHost, strconv.Itoa(action.Port)) + action.Path
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return fmt.Errorf("create request for %s: %w", target, err)
	}
	response, err := newHookHTTPClient().Do(request)
	if err != nil {
		return fmt.Errorf("request %s: %w", target, err)
	}
	if err := response.Body.Close(); err != nil {
		return fmt.Errorf("close response from %s: %w", target, err)
	}
	if response.StatusCode != action.ExpectStatus {
		return fmt.Errorf("%s answered %d, expected %d", target, response.StatusCode, action.ExpectStatus)
	}
	return nil
}

func tcpAction(ctx context.Context, port int) error {
	address := net.JoinHostPort(loopbackHost, strconv.Itoa(port))
	connection, err := (&net.Dialer{}).DialContext(ctx, loopbackNetwork, address)
	if err != nil {
		return fmt.Errorf("connect to %s: %w", address, err)
	}
	if err := connection.Close(); err != nil {
		return fmt.Errorf("close connection to %s: %w", address, err)
	}
	return nil
}

func (s *workloadSupervisor) runPostStart(ctx context.Context, config workloadConfig, run *workloadRun, output *workloadLog) {
	err := s.runHook(ctx, config, hookPostStart, *config.spec.PostStart, output)
	if err == nil || run.hasExited() || s.isStopping() {
		return
	}
	s.mu.Lock()
	run.postStartErr = err
	s.mu.Unlock()
	output.annotate("killing the workload because the postStart hook failed")
	if killErr := workloadCgroup.kill(); killErr != nil {
		Log("kill workload after a failed postStart hook: %v", killErr)
	}
}

func (s *workloadSupervisor) SaveWorkload(ctx context.Context, phase guest.SavePhase) error {
	s.saveMu.Lock()
	defer s.saveMu.Unlock()
	config, run, output, _ := s.snapshot()
	if config == nil || config.spec == nil || config.spec.Save == nil || run == nil || run.hasExited() {
		return nil
	}
	awaitingReadiness, err := workloadAwaitingReadiness(config.spec)
	if err != nil {
		return err
	}
	if awaitingReadiness {
		output.annotate("save %s skipped because the workload is not ready yet", phase)
		return nil
	}
	save := config.spec.Save
	saveContext, cancel := context.WithTimeout(ctx, time.Duration(save.TimeoutSeconds)*time.Second)
	defer cancel()
	switch phase {
	case guest.SavePhasePrepare:
		for index, step := range save.Prepare {
			if err := s.runAction(saveContext, *config, saveStepName(hookSavePrepare, index), step, output); err != nil {
				return err
			}
		}
		return nil
	case guest.SavePhaseResume:
		var resumeErr error
		for index, step := range save.Resume {
			resumeErr = errors.Join(resumeErr, s.runAction(saveContext, *config, saveStepName(hookSaveResume, index), step, output))
		}
		return resumeErr
	default:
		return fmt.Errorf("unsupported workload save phase %q", phase)
	}
}

func saveStepName(phase string, index int) string {
	return fmt.Sprintf("%s step %d", phase, index+1)
}

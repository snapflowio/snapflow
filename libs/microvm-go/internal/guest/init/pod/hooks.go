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

package pod

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os/exec"
	"strconv"
	"sync/atomic"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/launcher"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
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

func newHookHTTPClient(network *network.Container, connected *atomic.Bool) *http.Client {
	dial := func(ctx context.Context, protocol, address string) (net.Conn, error) {
		connection, err := network.Dial(ctx, protocol, address)
		if err == nil {
			connected.Store(true)
		}
		return connection, err
	}
	return &http.Client{
		Transport: &http.Transport{DialContext: dial, DisableKeepAlives: true},
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
}

func (c *containerSupervisor) runHook(ctx context.Context, run *containerRun, name string, hook guest.WorkloadHook) error {
	hookContext, cancel := context.WithTimeout(ctx, time.Duration(hook.TimeoutSeconds)*time.Second)
	defer cancel()
	return c.runAction(hookContext, run, name, hook.Action)
}

func (c *containerSupervisor) runAction(ctx context.Context, run *containerRun, name string, action guest.WorkloadAction) error {
	output := c.pod.output
	started := time.Now()
	output.Annotate(c.name(), "container %q %s hook started (%s)", c.name(), name, action.Kind)
	err := c.performAction(ctx, run, action, output.Stdout(c.name()), output.Stderr(c.name()))
	duration := time.Since(started).Round(hookDurationPrecision)
	if err != nil {
		output.Annotate(c.name(), "container %q %s hook failed after %s: %v", c.name(), name, duration, err)
		return fmt.Errorf("%s hook: %w", name, err)
	}
	output.Annotate(c.name(), "container %q %s hook succeeded after %s", c.name(), name, duration)
	return nil
}

func (c *containerSupervisor) performAction(ctx context.Context, run *containerRun, action guest.WorkloadAction, stdout, stderr io.Writer) error {
	var err error
	switch action.Kind {
	case guest.WorkloadActionExec:
		err = c.execAction(ctx, run, action.Command, stdout, stderr)
	case guest.WorkloadActionHTTP:
		err = httpAction(ctx, c.runtime.network, action)
	case guest.WorkloadActionTCP:
		err = tcpAction(ctx, c.runtime.network, action.Port)
	case guest.WorkloadActionLog:
		err = fmt.Errorf("log actions only gate readiness")
	default:
		err = fmt.Errorf("unsupported workload action %q", action.Kind)
	}
	if ctxErr := ctx.Err(); err != nil && ctxErr != nil {
		return fmt.Errorf("timed out: %w", errors.Join(ctxErr, err))
	}
	return err
}

func (c *containerSupervisor) execAction(ctx context.Context, run *containerRun, command []string, stdout, stderr io.Writer) error {
	child := exec.CommandContext(ctx, launcher.SelfExecutablePath)
	child.Stdout = stdout
	child.Stderr = stderr
	child.WaitDelay = hookOutputDrainDelay
	child.Cancel = func() error {
		return process.SignalLiveProcessGroup(child.Process.Pid, syscall.SIGKILL)
	}
	group, err := run.group.CreateTemporary(execCgroupPattern)
	if err != nil {
		return err
	}
	defer func() {
		go func() {
			if err := group.RemoveEmptied(); err != nil {
				logging.Log("keep the cgroup of a command in container %q until its run ends: %v", c.name(), err)
			}
		}()
	}()
	if err := launcher.StartInContainer(c.pod.children, child, group, c.runtime.execRequest(run.pid, command)); err != nil {
		return fmt.Errorf("start %v: %w", command, err)
	}
	code, err := c.pod.children.Wait(child)
	if err != nil {
		return fmt.Errorf("wait for %v: %w", command, err)
	}
	if code != 0 {
		return fmt.Errorf("%v exited with %s", command, process.DescribeExitCode(code))
	}
	return nil
}

func httpAction(ctx context.Context, network *network.Container, action guest.WorkloadAction) error {
	target := loopbackScheme + net.JoinHostPort(loopbackHost, strconv.Itoa(action.Port)) + action.Path
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return fmt.Errorf("create request for %s: %w", target, err)
	}
	var connected atomic.Bool
	response, err := newHookHTTPClient(network, &connected).Do(request)
	if err != nil {
		if action.ExpectStatus == guest.AnyAnswerStatus && connected.Load() {
			return nil
		}
		return fmt.Errorf("request %s: %w", target, err)
	}
	if err := response.Body.Close(); err != nil {
		return fmt.Errorf("close response from %s: %w", target, err)
	}
	if action.ExpectStatus == guest.AnyAnswerStatus {
		if response.StatusCode >= http.StatusInternalServerError {
			return fmt.Errorf("%s answered %d", target, response.StatusCode)
		}
		return nil
	}
	if response.StatusCode != action.ExpectStatus {
		return fmt.Errorf("%s answered %d, expected %d", target, response.StatusCode, action.ExpectStatus)
	}
	return nil
}

func tcpAction(ctx context.Context, network *network.Container, port int) error {
	address := net.JoinHostPort(loopbackHost, strconv.Itoa(port))
	connection, err := network.Dial(ctx, loopbackNetwork, address)
	if err != nil {
		return fmt.Errorf("connect to %s: %w", address, err)
	}
	if err := connection.Close(); err != nil {
		return fmt.Errorf("close connection to %s: %w", address, err)
	}
	return nil
}

func (c *containerSupervisor) runPostStart(ctx context.Context, run *containerRun) {
	err := c.runHook(ctx, run, hookPostStart, *c.spec().PostStart)
	if err == nil {
		return
	}
	c.pod.output.Annotate(c.name(), "killing container %q because the postStart hook failed", c.name())
	c.killRun(run, func(run *containerRun) { run.postStartErr = err })
}

func (c *containerSupervisor) save(ctx context.Context, phase guest.SavePhase) error {
	c.mu.Lock()
	run, ready := c.run, c.readyAt != nil
	c.mu.Unlock()
	spec := c.spec()
	if spec == nil || spec.Save == nil || run == nil || run.hasExited() {
		return nil
	}
	if !ready {
		c.pod.output.Annotate(c.name(), "container %q save %s skipped because it is not ready yet", c.name(), phase)
		return nil
	}
	saveContext, cancel := context.WithTimeout(ctx, time.Duration(spec.Save.TimeoutSeconds)*time.Second)
	defer cancel()
	switch phase {
	case guest.SavePhasePrepare:
		for index, step := range spec.Save.Prepare {
			if err := c.runAction(saveContext, run, saveStepName(hookSavePrepare, index), step); err != nil {
				return err
			}
		}
		return nil
	case guest.SavePhaseResume:
		var resumeErr error
		for index, step := range spec.Save.Resume {
			resumeErr = errors.Join(resumeErr, c.runAction(saveContext, run, saveStepName(hookSaveResume, index), step))
		}
		return resumeErr
	default:
		return fmt.Errorf("unsupported workload save phase %q", phase)
	}
}

func saveStepName(phase string, index int) string {
	return fmt.Sprintf("%s step %d", phase, index+1)
}

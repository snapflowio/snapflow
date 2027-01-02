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
	"os"
	"os/exec"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
)

type containerRun struct {
	command      *exec.Cmd
	group        cgroup.Group
	streams      *containerStreams
	pid          int
	startedAt    time.Time
	oomKills     process.OOMKillBaseline
	exited       chan struct{}
	exitCode     int
	waitErr      error
	postStartErr error
	livenessErr  error
	cancel       context.CancelFunc
}

func (c *containerSupervisor) startRun(ctx context.Context) (*containerRun, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.stopping || c.pod.halted() {
		return nil, nil
	}
	spec := c.spec()
	matcher, err := logging.NewPatternMatcher(workloadReadiness(spec))
	if err != nil {
		return nil, err
	}
	output := c.pod.output
	oomKills := process.RecordOOMKillBaseline(c.runtime.cgroup)
	streams, err := openContainerStreams(c.runtime.config.TTY, c.runtime.config.StdinOpen, output.Stdout(c.name(), matcher.Writers()...), output.Stderr(c.name(), matcher.Writers()...))
	if err != nil {
		return nil, err
	}
	group, initGroup, err := c.runtime.cgroup.CreateRun()
	if err != nil {
		return nil, errors.Join(err, streams.discard())
	}
	command, err := c.runtime.spawn(c.pod.children, initGroup, c.pod.containerHostname(c.runtime), streams)
	if err != nil {
		return nil, errors.Join(err, group.Kill(), streams.discard(), group.RemoveEmptied())
	}
	if err := streams.started(); err != nil {
		logging.Log("release the streams of container %q: %v", c.name(), err)
	}
	runContext, cancel := context.WithCancel(context.WithoutCancel(ctx))
	run := &containerRun{
		command:   command,
		group:     group,
		streams:   streams,
		pid:       command.Process.Pid,
		startedAt: time.Now(),
		oomKills:  oomKills,
		exited:    make(chan struct{}),
		cancel:    cancel,
	}
	c.run = run
	c.state = guest.ContainerRunning
	c.started = true
	c.readyAt = nil
	if spec != nil && spec.Health != nil {
		c.health, c.healthFailure = guest.ContainerHealthStarting, ""
	}
	go run.Wait(c.pod.children, c.runtime.cgroup)
	logging.Log("container %q started pid=%d: %v", c.name(), run.pid, c.runtime.config.Args)
	c.startProbes(runContext, run, matcher)
	if c.backoff.attempts > 0 {
		go c.settleBackoff(runContext)
	}
	c.pod.containerStarted()
	return run, nil
}

func (c *containerSupervisor) startProbes(ctx context.Context, run *containerRun, matcher *logging.PatternMatcher) {
	spec := c.spec()
	if spec != nil && spec.PostStart != nil {
		go c.runPostStart(ctx, run)
	}
	switch readiness, steady := workloadReadiness(spec), minimumReadyTime(spec); {
	case readiness != nil:
		go c.watchReadiness(ctx, run, *readiness, readinessProbeTimeout(spec), matcher)
	case steady > 0:
		go c.markReadyAfter(ctx, run, steady)
	default:
		c.markReadyLocked(ctx, run.startedAt)
	}
	if spec != nil && spec.Health != nil {
		go c.watchHealth(ctx, run, *spec.Health)
	}
	if spec != nil && spec.Liveness != nil {
		go c.watchLiveness(ctx, run, *spec.Liveness)
	}
}

func (run *containerRun) Wait(children *process.Reaper, group cgroup.Group) {
	run.exitCode, run.waitErr = children.Wait(run.command)
	if err := group.Kill(); err != nil {
		logging.Log("kill processes left in the container cgroup after its init exited: %v", err)
	}
	run.streams.ended()
	run.cancel()
	close(run.exited)
	if err := run.group.RemoveEmptied(); err != nil {
		logging.Log("remove the cgroup of an ended container run: %v", err)
	}
}

func (run *containerRun) signal(signal syscall.Signal) error {
	err := run.command.Process.Signal(signal)
	if errors.Is(err, os.ErrProcessDone) || errors.Is(err, syscall.ESRCH) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("signal container process %d: %w", run.pid, err)
	}
	return nil
}

func (run *containerRun) hasExited() bool {
	select {
	case <-run.exited:
		return true
	default:
		return false
	}
}

func (c *containerSupervisor) awaitRun(ctx context.Context, run *containerRun) {
	select {
	case <-run.exited:
	case <-ctx.Done():
		c.terminate(context.WithoutCancel(ctx), c.spec().StopGrace())
		<-run.exited
	}
	if run.waitErr != nil {
		logging.Log("wait for container %q: %v", c.name(), run.waitErr)
	}
	logging.Log("container %q exited code=%d", c.name(), run.exitCode)
}

func (c *containerSupervisor) killRun(run *containerRun, failure func(*containerRun)) {
	if run.hasExited() || c.halting() {
		return
	}
	c.mu.Lock()
	failure(run)
	c.mu.Unlock()
	if err := c.runtime.cgroup.Kill(); err != nil {
		logging.Log("kill container %q: %v", c.name(), err)
	}
}

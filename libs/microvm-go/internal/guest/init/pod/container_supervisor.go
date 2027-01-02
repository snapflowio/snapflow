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
	"slices"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"github.com/snapflowio/microvm-go/internal/guest/log"
)

const workloadRestartBackoffFactor = 2

type containerSupervisor struct {
	runtime *containerRuntime
	pod     *Supervisor
	resume  chan struct{}

	mu               sync.Mutex
	state            guest.ContainerState
	health           guest.ContainerHealth
	healthFailure    string
	restarts         int
	backoff          restartBackoff
	readyAt          *time.Time
	exit             *guestlog.Exit
	exitedAt         time.Time
	run              *containerRun
	started          bool
	stopping         bool
	forced           bool
	killedAfterGrace bool
	terminal         bool
	parked           bool
	restartGate      chan struct{}
}

func newContainerSupervisor(runtime *containerRuntime, pod *Supervisor) *containerSupervisor {
	return &containerSupervisor{runtime: runtime, pod: pod, resume: make(chan struct{}, 1), state: guest.ContainerCreated}
}

func (c *containerSupervisor) name() string {
	return c.runtime.name()
}

func (c *containerSupervisor) spec() *guest.WorkloadSpec {
	return c.runtime.config.Workload
}

func (c *containerSupervisor) supervise(ctx context.Context) {
	for {
		switch err := c.pod.awaitDependencies(ctx, c); {
		case err == nil:
			c.superviseRuns(ctx)
		case !errors.Is(err, errPodHalted):
			c.recordUnstarted(err)
		}
		if c.rearmForRestart(ctx) {
			continue
		}
		if !c.pod.awaitResume(ctx, c) {
			c.markTerminal()
			return
		}
	}
}

func (c *containerSupervisor) superviseRuns(ctx context.Context) {
	policy := c.spec().EffectiveRestartPolicy()
	c.resetBackoff()
	for {
		run, err := c.startRun(ctx)
		if err != nil {
			c.recordUnstarted(err)
			return
		}
		if run == nil {
			return
		}
		if err := c.pod.acknowledgeStart(); err != nil {
			c.pod.fail(err)
		}
		record, delay, restart := c.concludeRun(ctx, run, policy)
		c.recordExit(record, restart)
		if !restart || !c.waitForRestart(ctx, delay) {
			return
		}
	}
}

func (c *containerSupervisor) concludeRun(ctx context.Context, run *containerRun, policy guest.RestartPolicy) (guestlog.Exit, time.Duration, bool) {
	c.awaitRun(ctx, run)
	record := c.exitRecord(run)
	if ctx.Err() != nil || c.halting() || !policy.ShouldRestart(record.Reason, &record.Code) {
		return record, 0, false
	}
	delay, attempts, allowed := c.nextRestart(policy)
	if !allowed {
		record.RestartLimitReached = true
		record.Message = fmt.Sprintf("container %q reached the restart limit of %d attempts; last exit: %s", c.name(), attempts, record.Message)
		if record.Reason == guest.TerminationCompleted {
			record.Reason = guest.TerminationFailed
		}
		c.pod.output.Annotate(c.name(), "%s", record.Message)
		return record, 0, false
	}
	c.pod.output.Annotate(c.name(), "container %q %s (%s); restarting in %s (attempt %d)", c.name(), record.Reason, record.Message, delay, attempts)
	return record, delay, true
}

type restartBackoff struct {
	delay    time.Duration
	attempts int
}

func (c *containerSupervisor) nextRestart(policy guest.RestartPolicy) (delay time.Duration, attempts int, allowed bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if policy.RetriesExhausted(c.backoff.attempts) {
		return 0, c.backoff.attempts, false
	}
	delay = c.backoff.delay
	c.backoff.attempts++
	c.backoff.delay = min(delay*workloadRestartBackoffFactor, guest.WorkloadRestartMaximumDelay)
	return delay, c.backoff.attempts, true
}

func (c *containerSupervisor) resetBackoff() {
	c.mu.Lock()
	c.backoff = restartBackoff{delay: guest.WorkloadRestartInitialDelay}
	c.mu.Unlock()
}

func (c *containerSupervisor) settleBackoff(ctx context.Context) {
	if process.SleepContext(ctx, guest.WorkloadRestartStableAfter) {
		c.resetBackoff()
		c.pod.notify()
	}
}

func (c *containerSupervisor) waitForRestart(ctx context.Context, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	for {
		changes := c.pod.changes()
		if c.halting() {
			return false
		}
		select {
		case <-ctx.Done():
			return false
		case <-timer.C:
			return !c.halting()
		case <-changes:
		}
	}
}

func (c *containerSupervisor) exitRecord(run *containerRun) guestlog.Exit {
	c.mu.Lock()
	facts := process.WorkloadExitFacts{
		Code:             run.exitCode,
		WaitErr:          run.waitErr,
		Stopping:         c.stopping,
		Forced:           c.forced,
		KilledAfterGrace: c.killedAfterGrace,
		PostStartErr:     run.postStartErr,
		LivenessErr:      run.livenessErr,
	}
	restarts := c.restarts
	c.mu.Unlock()
	facts.OOMKilled = facts.Code == process.KilledExitCode && run.oomKills.KilledSince()
	reason, message := process.ClassifyWorkloadExit(facts)
	return guestlog.Exit{
		Code:         run.exitCode,
		GenerationID: c.runtime.generationID,
		Message:      message,
		Signal:       process.ExitSignalName(run.exitCode),
		Reason:       reason,
		Restarts:     restarts,
	}
}

func (c *containerSupervisor) recordExit(record guestlog.Exit, restarting bool) {
	c.mu.Lock()
	c.exit = &record
	c.exitedAt = time.Now().UTC()
	c.run = nil
	c.readyAt = nil
	c.health, c.healthFailure = "", ""
	c.state = guest.ContainerExited
	if restarting {
		c.state = guest.ContainerRestarting
		c.restarts++
	}
	c.mu.Unlock()
	c.pod.notify()
}

func (c *containerSupervisor) recordUnstarted(cause error) {
	c.pod.output.Annotate(c.name(), "container %q could not start: %v", c.name(), cause)
	c.recordExit(guestlog.Exit{
		Code:         process.ContainerSetupExitCode,
		GenerationID: c.runtime.generationID,
		Message:      cause.Error(),
		Reason:       guest.TerminationFailed,
	}, false)
}

func (c *containerSupervisor) markTerminal() {
	c.mu.Lock()
	c.terminal = true
	c.parked = false
	c.mu.Unlock()
	c.pod.notify()
}

func (c *containerSupervisor) halting() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.stopping || c.pod.halted()
}

func (c *containerSupervisor) markStopping(forced bool) bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.forced = c.forced || forced
	first := !c.stopping
	c.stopping = true
	return first
}

func (c *containerSupervisor) reactivate() {
	c.mu.Lock()
	c.stopping, c.forced, c.killedAfterGrace, c.parked, c.started = false, false, false, false, false
	c.state = guest.ContainerCreated
	c.mu.Unlock()
	select {
	case c.resume <- struct{}{}:
	default:
	}
}

func (c *containerSupervisor) status() guest.ContainerStatus {
	c.mu.Lock()
	defer c.mu.Unlock()
	status := guest.ContainerStatus{
		Name: c.name(), State: c.state, Restarts: c.restarts, RestartAttempts: c.backoff.attempts, ReadyAt: c.readyAt, Health: c.health, HealthFailure: c.healthFailure,
	}
	if c.exit != nil && c.state != guest.ContainerRunning {
		termination := c.exit.Termination(c.exitedAt)
		status.Termination = &termination
	}
	return status
}

func (c *containerSupervisor) process() (guest.ContainerProcess, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.run == nil {
		return guest.ContainerProcess{}, false
	}
	return guest.ContainerProcess{
		Name:    c.name(),
		PID:     c.run.pid,
		Rootfs:  c.runtime.paths.rootfs(),
		User:    c.runtime.launch.User,
		Workdir: c.runtime.launch.Workdir,
		Env:     slices.Clone(c.runtime.launch.Env),
	}, true
}

func (c *containerSupervisor) finalExit() *guestlog.Exit {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.exit
}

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
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/log"
)

const probeOutputBytes = 1 << 10

func workloadReadiness(spec *guest.WorkloadSpec) *guest.WorkloadReadiness {
	if spec == nil {
		return nil
	}
	return spec.Readiness
}

func minimumReadyTime(spec *guest.WorkloadSpec) time.Duration {
	if spec == nil {
		return 0
	}
	return time.Duration(spec.MinimumReadySeconds) * time.Second
}

func (c *containerSupervisor) markReadyAfter(ctx context.Context, run *containerRun, steady time.Duration) {
	if sleepContext(ctx, steady) {
		c.markReady(ctx, run.startedAt)
	}
}

func readinessProbeTimeout(spec *guest.WorkloadSpec) time.Duration {
	if spec.Health != nil {
		return time.Duration(spec.Health.TimeoutSeconds) * time.Second
	}
	return time.Duration(spec.Readiness.IntervalSeconds) * time.Second
}

func (c *containerSupervisor) watchReadiness(ctx context.Context, run *containerRun, readiness guest.WorkloadReadiness, timeout time.Duration, matcher *logging.PatternMatcher) {
	interval := time.Duration(readiness.IntervalSeconds) * time.Second
	var ticks <-chan time.Time
	if matcher == nil {
		if c.probe(ctx, run, readiness.Probe, timeout) == nil {
			c.markReady(ctx, run.startedAt)
			return
		}
		ticker := time.NewTicker(interval)
		defer ticker.Stop()
		ticks = ticker.C
	}
	startGrace := time.NewTimer(time.Duration(readiness.StartGraceSeconds) * time.Second)
	defer startGrace.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-matcher.Matched():
			c.markReady(ctx, run.startedAt)
			return
		case <-ticks:
			if c.probe(ctx, run, readiness.Probe, timeout) == nil {
				c.markReady(ctx, run.startedAt)
				return
			}
		case <-startGrace.C:
			c.pod.output.Annotate(c.name(), "container %q readiness probe has not passed within the %ds start grace; still probing", c.name(), readiness.StartGraceSeconds)
		}
	}
}

func (c *containerSupervisor) markReady(ctx context.Context, started time.Time) {
	c.mu.Lock()
	c.markReadyLocked(ctx, started)
	c.mu.Unlock()
	c.pod.notify()
}

func (c *containerSupervisor) markReadyLocked(ctx context.Context, started time.Time) {
	if ctx.Err() != nil {
		return
	}
	readyAt := time.Now().UTC()
	c.readyAt = &readyAt
	c.pod.output.Annotate(c.name(), "container %q became ready after %s", c.name(), readyAt.Sub(started).Round(hookDurationPrecision))
}

func (c *containerSupervisor) watchHealth(ctx context.Context, run *containerRun, health guest.WorkloadHealth) {
	started := time.Now()
	startPeriod := time.Duration(health.StartPeriodSeconds) * time.Second
	timeout := time.Duration(health.TimeoutSeconds) * time.Second
	failures := 0
	passed := false
	for {
		inStartPeriod := !passed && time.Since(started) < startPeriod
		interval := time.Duration(health.IntervalSeconds) * time.Second
		if inStartPeriod && health.StartIntervalSeconds > 0 {
			interval = time.Duration(health.StartIntervalSeconds) * time.Second
		}
		if !sleepContext(ctx, interval) {
			return
		}
		probeErr := c.probe(ctx, run, health.Probe, timeout)
		switch {
		case probeErr == nil:
			failures = 0
			passed = true
			c.setHealth(guest.ContainerHealthHealthy, "")
		case ctx.Err() == nil && !inStartPeriod:
			failures++
			if failures >= health.Retries {
				c.setHealth(guest.ContainerHealthUnhealthy, guestlog.Line(probeErr.Error(), guest.MaximumHealthFailureBytes))
			}
		}
	}
}

func (c *containerSupervisor) setHealth(health guest.ContainerHealth, failure string) {
	c.mu.Lock()
	changed := c.health != health
	c.health, c.healthFailure = health, failure
	c.mu.Unlock()
	if changed {
		reason := ""
		if failure != "" {
			reason = ": " + failure
		}
		c.pod.output.Annotate(c.name(), "container %q is %s%s", c.name(), health, reason)
		c.pod.notify()
	}
}

func (c *containerSupervisor) watchLiveness(ctx context.Context, run *containerRun, liveness guest.WorkloadLiveness) {
	if !sleepContext(ctx, time.Duration(liveness.InitialDelaySeconds)*time.Second) {
		return
	}
	period := time.Duration(liveness.PeriodSeconds) * time.Second
	failures := 0
	for sleepContext(ctx, period) {
		probeErr := c.probe(ctx, run, liveness.Probe, period)
		if probeErr == nil {
			failures = 0
			continue
		}
		failures++
		if failures < liveness.FailureThreshold {
			continue
		}
		failure := fmt.Errorf("%d consecutive probes failed: %w", failures, probeErr)
		c.pod.output.Annotate(c.name(), "container %q liveness probe failed %d times; restarting it: %v", c.name(), failures, probeErr)
		c.killRun(run, func(run *containerRun) { run.livenessErr = failure })
		return
	}
}

func (c *containerSupervisor) probe(ctx context.Context, run *containerRun, action guest.WorkloadAction, timeout time.Duration) error {
	probeContext, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	output := &probeOutput{}
	err := c.performAction(probeContext, run, action, output, output)
	if err != nil && len(output.tail) > 0 {
		return fmt.Errorf("%w: %s", err, guestlog.Line(string(output.tail), probeOutputBytes))
	}
	return err
}

type probeOutput struct {
	tail []byte
}

func (output *probeOutput) Write(content []byte) (int, error) {
	output.tail = append(output.tail, content...)
	output.tail = output.tail[max(0, len(output.tail)-probeOutputBytes):]
	return len(content), nil
}

func sleepContext(ctx context.Context, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}

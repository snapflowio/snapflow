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
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
)

func (c *containerSupervisor) terminate(ctx context.Context, grace time.Duration) {
	stopContext, cancel := context.WithTimeout(ctx, grace)
	defer cancel()
	first := c.markStopping(false)
	c.pod.notify()
	c.mu.Lock()
	run := c.run
	c.mu.Unlock()
	if first && run != nil && !run.hasExited() {
		c.requestStop(stopContext, run)
	}
	if run != nil && !run.hasExited() {
		select {
		case <-run.exited:
		case <-stopContext.Done():
		}
	}
	if run != nil && !run.hasExited() {
		c.mu.Lock()
		c.killedAfterGrace = true
		c.mu.Unlock()
		c.pod.output.Annotate(c.name(), "the stop grace expired; killing container %q", c.name())
	}
	if err := c.runtime.cgroup.Kill(); err != nil {
		logging.Log("kill container %q cgroup: %v", c.name(), err)
	}
}

func (c *containerSupervisor) requestStop(ctx context.Context, run *containerRun) {
	if spec := c.spec(); spec != nil && spec.PreStop != nil {
		if err := c.runHook(ctx, run, hookPreStop, *spec.PreStop); err != nil {
			logging.Log("continuing the stop of container %q after the preStop hook: %v", c.name(), err)
		}
	}
	if run.hasExited() {
		return
	}
	stopSignal, name := resolveStopSignal(c.runtime.config.StopSignal)
	c.pod.output.Annotate(c.name(), "sending %s to container %q with %s of the stop grace left", name, c.name(), remaining(ctx))
	if err := run.signal(stopSignal); err != nil {
		logging.Log("signal container %q: %v", c.name(), err)
	}
}

func (c *containerSupervisor) Kill() error {
	c.markStopping(true)
	return c.runtime.cgroup.Kill()
}

func resolveStopSignal(name string) (syscall.Signal, string) {
	if name == "" {
		name = guest.DefaultWorkloadStopSignal
	}
	stopSignal, err := process.StopSignalNumber(name)
	if err != nil {
		logging.Log("%v; sending %s", err, guest.DefaultWorkloadStopSignal)
		return syscall.SIGTERM, guest.DefaultWorkloadStopSignal
	}
	return stopSignal, name
}

func remaining(ctx context.Context) time.Duration {
	deadline, ok := ctx.Deadline()
	if !ok {
		return 0
	}
	return max(time.Until(deadline), 0).Round(time.Millisecond)
}

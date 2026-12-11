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
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

const userSessionStopSignal = syscall.SIGTERM

func (s *workloadSupervisor) StopWorkload(ctx context.Context, request guest.WorkloadStopRequest) (guest.Termination, error) {
	signalName := request.Signal
	if config, _, _, _ := s.snapshot(); signalName == "" && config != nil {
		signalName = config.stopSignal
	}
	s.terminate(ctx, guest.ClampStopGrace(time.Duration(request.GraceSeconds)*time.Second), signalName)
	if err := s.awaitFinished(ctx); err != nil {
		return guest.Termination{}, err
	}
	syscall.Sync()
	return s.termination(time.Now().UTC()), nil
}

func (s *workloadSupervisor) KillWorkload(context.Context) error {
	s.markStopping(true)
	err := errors.Join(workloadCgroup.kill(), userSessionCgroup.kill())
	syscall.Sync()
	return err
}

func (s *workloadSupervisor) terminate(ctx context.Context, grace time.Duration, signalName string) {
	stopContext, cancel := context.WithTimeout(ctx, grace)
	defer cancel()
	first := s.markStopping(false)
	config, run, output, _ := s.snapshot()
	if first && run != nil && !run.hasExited() && config.spec != nil && config.spec.PreStop != nil {
		if err := s.runHook(stopContext, *config, hookPreStop, *config.spec.PreStop, output); err != nil {
			Log("continuing the workload stop after the preStop hook: %v", err)
		}
	}
	stopSignal, stopSignalName := resolveStopSignal(signalName)
	if run != nil && !run.hasExited() {
		output.annotate("sending %s to the workload with %s of the stop grace left", stopSignalName, remaining(stopContext))
		if err := run.signal(stopSignal); err != nil {
			Log("signal workload process: %v", err)
		}
	}
	if err := userSessionCgroup.signal(userSessionStopSignal); err != nil {
		Log("signal user session cgroup: %v", err)
	}
	awaitQuiet(stopContext, run)
	if run != nil && !run.hasExited() {
		s.mu.Lock()
		s.killedAfterGrace = true
		s.mu.Unlock()
		output.annotate("the stop grace of %s expired; killing the workload", grace)
	}
	if err := errors.Join(workloadCgroup.kill(), userSessionCgroup.kill()); err != nil {
		Log("kill sandbox cgroups: %v", err)
	}
}

func awaitQuiet(ctx context.Context, run *workloadRun) {
	if run != nil {
		select {
		case <-run.exited:
		case <-ctx.Done():
			return
		}
	}
	for _, group := range []cgroup{workloadCgroup, userSessionCgroup} {
		if err := group.waitEmpty(ctx); err != nil {
			if ctx.Err() == nil {
				Log("wait for cgroup %s to empty: %v", group, err)
			}
			return
		}
	}
}

func (s *workloadSupervisor) awaitFinished(ctx context.Context) error {
	if _, _, _, phase := s.snapshot(); phase == workloadPending {
		return nil
	}
	select {
	case <-s.finished:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for the workload to finish stopping: %w", context.Cause(ctx))
	}
}

func resolveStopSignal(name string) (syscall.Signal, string) {
	if name == "" {
		name = guest.DefaultWorkloadStopSignal
	}
	stopSignal, err := stopSignalNumber(name)
	if err != nil {
		Log("%v; sending %s", err, guest.DefaultWorkloadStopSignal)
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

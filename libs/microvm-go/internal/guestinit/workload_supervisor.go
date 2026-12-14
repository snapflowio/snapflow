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
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guestlog"
)

const workloadRestartBackoffFactor = 2

type workloadPhase int

const (
	workloadPending workloadPhase = iota
	workloadSupervising
	workloadFinished
)

type workloadConfig struct {
	args         []string
	dir          string
	env          []string
	identity     workloadIdentity
	spec         *guest.WorkloadSpec
	stopSignal   string
	generationID string
}

type workloadOutcome struct {
	exit          *guestlog.Exit
	stopRequested bool
}

type workloadSupervisor struct {
	children *childReaper
	finished chan struct{}
	saveMu   sync.Mutex

	mu               sync.Mutex
	phase            workloadPhase
	config           *workloadConfig
	output           *workloadLog
	run              *workloadRun
	stopRequested    chan struct{}
	stopping         bool
	forced           bool
	killedAfterGrace bool
	final            *guestlog.Exit
}

func newWorkloadSupervisor(children *childReaper) *workloadSupervisor {
	return &workloadSupervisor{
		children:      children,
		finished:      make(chan struct{}),
		stopRequested: make(chan struct{}),
	}
}

func (s *workloadSupervisor) supervise(ctx context.Context, config workloadConfig, acknowledge func() error) (workloadOutcome, error) {
	if !s.begin(config) {
		return s.finish(nil), nil
	}
	if len(config.args) == 0 {
		Log("no entrypoint configured; keeping guest components online")
		if err := acknowledge(); err != nil {
			return s.finish(nil), err
		}
		select {
		case <-ctx.Done():
			return s.finish(nil), context.Cause(ctx)
		case <-s.stopRequested:
			return s.finish(nil), nil
		}
	}
	output := openWorkloadLog()
	s.mu.Lock()
	s.output = output
	s.mu.Unlock()
	record, err := s.superviseRuns(ctx, config, output, acknowledge)
	if record != nil {
		output.finish(record.Code)
	} else {
		output.close()
	}
	return s.finish(record), err
}

func (s *workloadSupervisor) begin(config workloadConfig) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.config = &config
	if s.stopping {
		return false
	}
	s.phase = workloadSupervising
	return true
}

func (s *workloadSupervisor) superviseRuns(ctx context.Context, config workloadConfig, output *workloadLog, acknowledge func() error) (*guestlog.Exit, error) {
	policy := config.spec.EffectiveRestartPolicy()
	backoff := restartBackoff{delay: guest.WorkloadRestartInitialDelay}
	var previous *guestlog.Exit
	for restarts := 0; ; restarts++ {
		run, err := s.startRun(ctx, config, output)
		var startFailure *workloadStartError
		if errors.As(err, &startFailure) {
			record := startFailure.exitRecord(config.generationID, restarts)
			output.annotate("workload could not start: %s", record.Message)
			return &record, nil
		}
		if err != nil || run == nil {
			return previous, err
		}
		if restarts == 0 {
			if err := acknowledge(); err != nil {
				return nil, s.abortRun(run, err)
			}
		}
		record, restart, err := s.concludeRun(ctx, config, run, restarts, policy, &backoff, output)
		if !restart {
			return &record, err
		}
		previous = &record
	}
}

func (s *workloadSupervisor) concludeRun(
	ctx context.Context,
	config workloadConfig,
	run *workloadRun,
	restarts int,
	policy guest.RestartPolicy,
	backoff *restartBackoff,
	output *workloadLog,
) (guestlog.Exit, bool, error) {
	waitErr := s.awaitRun(ctx, config, run)
	record := s.exitRecord(config, run, restarts)
	if waitErr != nil || s.isStopping() || !policy.ShouldRestart(record.Reason, &record.Code) {
		return record, false, waitErr
	}
	delay, allowed := backoff.next(time.Since(run.startedAt))
	if !allowed {
		record.RestartLimitReached = true
		record.Message = fmt.Sprintf("the workload reached the restart limit of %d attempts; last exit: %s", guest.WorkloadRestartMaximumTries, record.Message)
		if record.Reason == guest.TerminationCompleted {
			record.Reason = guest.TerminationFailed
		}
		output.annotate("%s", record.Message)
		return record, false, nil
	}
	output.annotate("workload %s (%s); restarting in %s (attempt %d of %d)", record.Reason, record.Message, delay, backoff.attempts, guest.WorkloadRestartMaximumTries)
	if !s.waitForRestart(ctx, delay) {
		if s.isStopping() {
			record.Reason = guest.TerminationGracefulStopped
		}
		return record, false, context.Cause(ctx)
	}
	return record, true, nil
}

type restartBackoff struct {
	delay    time.Duration
	attempts int
}

func (backoff *restartBackoff) next(uptime time.Duration) (time.Duration, bool) {
	if uptime >= guest.WorkloadRestartStableAfter {
		backoff.attempts = 0
		backoff.delay = guest.WorkloadRestartInitialDelay
	}
	if backoff.attempts >= guest.WorkloadRestartMaximumTries {
		return 0, false
	}
	delay := backoff.delay
	backoff.attempts++
	backoff.delay = min(backoff.delay*workloadRestartBackoffFactor, guest.WorkloadRestartMaximumDelay)
	return delay, true
}

func (s *workloadSupervisor) exitRecord(config workloadConfig, run *workloadRun, restarts int) guestlog.Exit {
	s.mu.Lock()
	facts := workloadExitFacts{
		code:             run.exitCode,
		waitErr:          run.waitErr,
		stopping:         s.stopping,
		forced:           s.forced,
		killedAfterGrace: s.killedAfterGrace,
		postStartErr:     run.postStartErr,
	}
	s.mu.Unlock()
	facts.oomKilled = facts.code == killedExitCode && run.oomKills.killedSince()
	reason, message := classifyWorkloadExit(facts)
	return guestlog.Exit{
		Code:         run.exitCode,
		GenerationID: config.generationID,
		Message:      message,
		Signal:       exitSignalName(run.exitCode),
		Reason:       reason,
		Restarts:     restarts,
	}
}

func (s *workloadSupervisor) waitForRestart(ctx context.Context, delay time.Duration) bool {
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-s.stopRequested:
		return false
	case <-timer.C:
		return !s.isStopping()
	}
}

func (s *workloadSupervisor) finish(record *guestlog.Exit) workloadOutcome {
	if record != nil {
		line := guestlog.FormatExit(*record)
		Log("%s", line)
		if err := publishExitRecord(line); err != nil {
			Log("publish workload exit record: %v", err)
		}
	}
	s.mu.Lock()
	s.phase = workloadFinished
	s.final = record
	stopRequested := s.stopping
	s.mu.Unlock()
	close(s.finished)
	return workloadOutcome{exit: record, stopRequested: stopRequested}
}

func (s *workloadSupervisor) isStopping() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.stopping
}

func (s *workloadSupervisor) markStopping(forced bool) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.forced = s.forced || forced
	if s.stopping {
		return false
	}
	s.stopping = true
	close(s.stopRequested)
	return true
}

func (s *workloadSupervisor) snapshot() (*workloadConfig, *workloadRun, *workloadLog, workloadPhase) {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.config, s.run, s.output, s.phase
}

func (s *workloadSupervisor) termination(at time.Time) guest.Termination {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.final != nil {
		return s.final.Termination(at)
	}
	reason := guest.TerminationGracefulStopped
	if s.forced {
		reason = guest.TerminationForceStopped
	}
	return guest.Termination{Reason: reason, Message: "no workload process was running", At: at}
}

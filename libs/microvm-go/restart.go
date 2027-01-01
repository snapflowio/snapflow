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

package microvm

import (
	"errors"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	backoffGrowthFactor = 2
	firstRestartAttempt = 1
)

type RestartReason string

const RestartUnexpectedExit RestartReason = "unexpected_exit"

type RestartBlockedReason string

const (
	RestartBlockedManualStop          RestartBlockedReason = "manual_stop"
	RestartBlockedMaxAttemptsExceeded RestartBlockedReason = "max_attempts_exceeded"
	RestartBlockedInterrupted         RestartBlockedReason = "interrupted"
	RestartBlockedEngineStop          RestartBlockedReason = "engine_stop"
)

type RestartPolicy struct {
	Backoff      time.Duration `json:"backoff"`
	MaxBackoff   time.Duration `json:"maxBackoff"`
	MaxAttempts  int           `json:"maxAttempts,omitempty"`
	StableAfter  time.Duration `json:"stableAfter"`
	OnMemoryKill bool          `json:"onMemoryKill,omitempty"`
}

type RestartStatus struct {
	Attempts      int                  `json:"attempts,omitempty"`
	LastAttemptAt *time.Time           `json:"lastAttemptAt,omitempty"`
	NextAttemptAt *time.Time           `json:"nextAttemptAt,omitempty"`
	BlockedReason RestartBlockedReason `json:"blockedReason,omitempty"`
	LastReason    RestartReason        `json:"lastReason,omitempty"`
}

func (p *RestartPolicy) Validate() error {
	if p == nil {
		return nil
	}
	if p.Backoff <= 0 || p.StableAfter <= 0 {
		return errors.New("restart backoff and stable period must be positive")
	}
	if p.MaxBackoff < p.Backoff {
		return errors.New("restart max backoff must not be shorter than the restart backoff")
	}
	if p.MaxAttempts < 0 {
		return errors.New("restart max attempts must not be negative")
	}
	return nil
}

func (p *RestartPolicy) attemptBackoff(attempt int) time.Duration {
	delay := p.Backoff
	for step := firstRestartAttempt; step < attempt && delay < p.MaxBackoff; step++ {
		delay *= backoffGrowthFactor
	}
	return min(delay, p.MaxBackoff)
}

func (p *RestartPolicy) Schedule(status RestartStatus, now time.Time) RestartStatus {
	if p == nil || status.BlockedReason != "" {
		return status
	}
	next := now.UTC().Add(p.attemptBackoff(status.Attempts + firstRestartAttempt))
	status.NextAttemptAt = &next
	return status
}

func (p *RestartPolicy) Pending(status RestartStatus, termination *guest.Termination) bool {
	return p != nil && status.BlockedReason == "" && status.NextAttemptAt != nil && p.ShouldRestart(termination)
}

func (p *RestartPolicy) ShouldRestart(termination *guest.Termination) bool {
	if p == nil {
		return false
	}
	return termination == nil || termination.Reason == guest.TerminationCrashed ||
		(p.OnMemoryKill && termination.Reason == guest.TerminationOOMKilled)
}

func (p *RestartPolicy) PrepareAttempt(status RestartStatus, now time.Time) (RestartStatus, bool) {
	now = now.UTC()
	if p == nil || status.BlockedReason != "" {
		return status, false
	}
	if status.NextAttemptAt != nil && now.Before(status.NextAttemptAt.UTC()) {
		return status, false
	}
	if status.LastAttemptAt != nil {
		next := status.LastAttemptAt.UTC().Add(p.attemptBackoff(status.Attempts))
		if now.Before(next) {
			status.NextAttemptAt = &next
			return status, false
		}
	}
	if p.MaxAttempts > 0 && status.Attempts >= p.MaxAttempts {
		status.BlockedReason = RestartBlockedMaxAttemptsExceeded
		status.NextAttemptAt = nil
		return status, false
	}
	status.Attempts++
	status.LastAttemptAt = &now
	status.NextAttemptAt = &now
	return status, true
}

func (p *RestartPolicy) FailedAttempt(status RestartStatus, now time.Time) RestartStatus {
	if p == nil || (p.MaxAttempts > 0 && status.Attempts >= p.MaxAttempts) {
		status.BlockedReason = RestartBlockedMaxAttemptsExceeded
		status.NextAttemptAt = nil
		return status
	}
	next := now.UTC().Add(p.attemptBackoff(status.Attempts + firstRestartAttempt))
	status.NextAttemptAt = &next
	return status
}

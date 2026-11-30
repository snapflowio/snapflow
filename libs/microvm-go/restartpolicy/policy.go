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

package restartpolicy

import (
	"errors"
	"time"
)

const (
	backoffGrowthFactor = 2
	firstRestartAttempt = 1
)

type Reason string

const ReasonUnexpectedExit Reason = "unexpected_exit"

type BlockedReason string

const (
	BlockedReasonManualStop          BlockedReason = "manual_stop"
	BlockedReasonMaxAttemptsExceeded BlockedReason = "max_attempts_exceeded"
	BlockedReasonInterrupted         BlockedReason = "interrupted"
)

type Policy struct {
	Backoff     time.Duration `json:"backoff"`
	MaxBackoff  time.Duration `json:"maxBackoff"`
	MaxAttempts int           `json:"maxAttempts,omitempty"`
	StableAfter time.Duration `json:"stableAfter"`
}

type Status struct {
	Attempts      int           `json:"attempts,omitempty"`
	LastAttemptAt *time.Time    `json:"lastAttemptAt,omitempty"`
	NextAttemptAt *time.Time    `json:"nextAttemptAt,omitempty"`
	BlockedReason BlockedReason `json:"blockedReason,omitempty"`
	LastReason    Reason        `json:"lastReason,omitempty"`
}

func Validate(policy *Policy) error {
	if policy == nil {
		return nil
	}
	if policy.Backoff <= 0 || policy.StableAfter <= 0 {
		return errors.New("restart backoff and stable period must be positive")
	}
	if policy.MaxBackoff < policy.Backoff {
		return errors.New("restart max backoff must not be shorter than the restart backoff")
	}
	if policy.MaxAttempts < 0 {
		return errors.New("restart max attempts must not be negative")
	}
	return nil
}

func AttemptBackoff(policy *Policy, attempt int) time.Duration {
	delay := policy.Backoff
	for step := firstRestartAttempt; step < attempt && delay < policy.MaxBackoff; step++ {
		delay *= backoffGrowthFactor
	}
	return min(delay, policy.MaxBackoff)
}

func ScheduleRestart(policy *Policy, status Status, now time.Time) Status {
	if policy == nil || status.BlockedReason != "" {
		return status
	}
	next := now.UTC().Add(AttemptBackoff(policy, status.Attempts+firstRestartAttempt))
	status.NextAttemptAt = &next
	return status
}

func Pending(policy *Policy, status Status, exitCode *int) bool {
	return policy != nil && status.BlockedReason == "" && status.NextAttemptAt != nil && ShouldRestart(policy, exitCode)
}

func ShouldRestart(policy *Policy, exitCode *int) bool {
	return policy != nil && (exitCode == nil || *exitCode != 0)
}

func PrepareAttempt(policy *Policy, status Status, now time.Time) (Status, bool) {
	now = now.UTC()
	if policy == nil || status.BlockedReason != "" {
		return status, false
	}
	if status.NextAttemptAt != nil && now.Before(status.NextAttemptAt.UTC()) {
		return status, false
	}
	if status.LastAttemptAt != nil {
		next := status.LastAttemptAt.UTC().Add(AttemptBackoff(policy, status.Attempts))
		if now.Before(next) {
			status.NextAttemptAt = &next
			return status, false
		}
	}
	if policy.MaxAttempts > 0 && status.Attempts >= policy.MaxAttempts {
		status.BlockedReason = BlockedReasonMaxAttemptsExceeded
		status.NextAttemptAt = nil
		return status, false
	}
	status.Attempts++
	status.LastAttemptAt = &now
	status.NextAttemptAt = nil
	return status, true
}

func FailedAttempt(policy *Policy, status Status, now time.Time) Status {
	if policy == nil || (policy.MaxAttempts > 0 && status.Attempts >= policy.MaxAttempts) {
		status.BlockedReason = BlockedReasonMaxAttemptsExceeded
		status.NextAttemptAt = nil
		return status
	}
	next := now.UTC().Add(AttemptBackoff(policy, status.Attempts+firstRestartAttempt))
	status.NextAttemptAt = &next
	return status
}

func ManualStopStatus() Status {
	return Status{BlockedReason: BlockedReasonManualStop}
}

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

package cloudhypervisor

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	pollFastWindow   = time.Second
	pollFastInterval = 2 * time.Millisecond
	pollSlowInterval = 25 * time.Millisecond
)

var (
	ErrProcessExited       = errors.New("the microVM process exited")
	errProcessStillRunning = errors.New("the microVM process is still running")
)

func pollProcessExit(ctx context.Context, process Process) bool {
	_, err := reconnect.Retry(ctx, reconnect.UnlimitedAttempts, pollSchedule(), func() (struct{}, error) {
		if process.Running() {
			return struct{}{}, errProcessStillRunning
		}
		return struct{}{}, nil
	})
	return err == nil || !process.Running()
}

func pollSchedule() func() time.Duration {
	startedAt := time.Now()
	return func() time.Duration {
		if time.Since(startedAt) < pollFastWindow {
			return pollFastInterval
		}
		return pollSlowInterval
	}
}

func (process Process) RetryWhileRunning(ctx context.Context, operation func() error, retryable func(error) bool) error {
	_, err := reconnect.Retry(ctx, reconnect.UnlimitedAttempts, pollSchedule(), func() (struct{}, error) {
		operationErr := operation()
		if operationErr == nil {
			return struct{}{}, nil
		}
		if !process.Running() {
			return struct{}{}, reconnect.Permanent(fmt.Errorf("%w: %w", ErrProcessExited, operationErr))
		}
		if !retryable(operationErr) {
			return struct{}{}, reconnect.Permanent(operationErr)
		}
		return struct{}{}, operationErr
	})
	return err
}

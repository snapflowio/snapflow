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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/internal/retry"
)

const (
	guestPollFastWindow   = time.Second
	guestPollFastInterval = 2 * time.Millisecond
	guestPollSlowInterval = 25 * time.Millisecond
)

func guestPollSchedule() retry.Schedule {
	startedAt := time.Now()
	return func() time.Duration {
		if time.Since(startedAt) < guestPollFastWindow {
			return guestPollFastInterval
		}
		return guestPollSlowInterval
	}
}

func retryGuestOperation(
	ctx context.Context,
	operation func() error,
	retryable func(error) bool,
) error {
	_, err := retry.Do(ctx, retry.Unlimited, guestPollSchedule(), func() (struct{}, error) {
		operationErr := operation()
		if operationErr != nil && !retryable(operationErr) {
			return struct{}{}, retry.Permanent(operationErr)
		}
		return struct{}{}, operationErr
	})
	return err
}

var errVMMExited = errors.New("the microVM process exited")

func retryWhileRunning(
	ctx context.Context,
	process hypervisor.Process,
	operation func() error,
	retryable func(error) bool,
) error {
	return retryGuestOperation(
		ctx,
		func() error {
			err := operation()
			if err != nil && !process.Running() {
				return fmt.Errorf("%w: %w", errVMMExited, err)
			}
			return err
		},
		func(err error) bool { return !errors.Is(err, errVMMExited) && retryable(err) },
	)
}

func retryEveryError(err error) bool {
	return err != nil
}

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

package retry

import (
	"context"
	"errors"
	"fmt"
	"math/rand/v2"
	"time"
)

const (
	Unlimited        = 0
	jitterSpanFactor = 2
)

type permanentError struct {
	err error
}

func (e *permanentError) Error() string {
	return e.err.Error()
}

func (e *permanentError) Unwrap() error {
	return e.err
}

func Permanent(err error) error {
	return &permanentError{err: err}
}

type afterError struct {
	delay time.Duration
}

func (e *afterError) Error() string {
	return fmt.Sprintf("retry after %s", e.delay)
}

func After(delay time.Duration) error {
	return &afterError{delay: delay}
}

type Schedule func() time.Duration

func Exponential(initial, maximum time.Duration, factor, jitter float64) Schedule {
	delay := float64(initial)
	return func() time.Duration {
		current := delay
		delay = min(delay*factor, float64(maximum))
		multiplier := 1 - jitter + rand.Float64()*(jitterSpanFactor*jitter)
		return min(time.Duration(current*multiplier), maximum)
	}
}

func Do[T any](ctx context.Context, attempts int, schedule Schedule, operation func() (T, error)) (T, error) {
	for attempt := 1; ; attempt++ {
		result, err := operation()
		if err == nil {
			return result, nil
		}
		var permanent *permanentError
		if errors.As(err, &permanent) {
			return result, permanent.err
		}
		if attempts != Unlimited && attempt >= attempts {
			return result, err
		}
		delay := schedule()
		var after *afterError
		if errors.As(err, &after) {
			delay = after.delay
		}
		if waitErr := wait(ctx, delay); waitErr != nil {
			return result, errors.Join(waitErr, err)
		}
	}
}

func wait(ctx context.Context, delay time.Duration) error {
	if err := context.Cause(ctx); err != nil {
		return err
	}
	timer := time.NewTimer(delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return context.Cause(ctx)
	case <-timer.C:
		return nil
	}
}

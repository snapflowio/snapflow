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

package transfer

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	retryAttempts    = 5
	retryInitial     = time.Second
	retryMaximum     = 30 * time.Second
	retryFactor      = 2
	retryJitter      = 0.2
	headerRetryAfter = "Retry-After"
)

func Retry[T any](ctx context.Context, operation func() (T, error)) (T, error) {
	schedule := reconnect.Backoff{Minimum: retryInitial, Maximum: retryMaximum, Factor: retryFactor, Jitter: retryJitter}
	return reconnect.Retry(ctx, retryAttempts, schedule.Next, func() (T, error) {
		result, err := operation()
		if err != nil && ctx.Err() != nil {
			return result, reconnect.Permanent(err)
		}
		return result, err
	})
}

func RetryableStatus(statusCode int) bool {
	switch statusCode {
	case http.StatusRequestTimeout, http.StatusTooEarly, http.StatusTooManyRequests:
		return true
	case http.StatusNotImplemented, http.StatusHTTPVersionNotSupported:
		return false
	}
	return statusCode >= http.StatusInternalServerError
}

func ClassifyStatus(response *http.Response, failure error) error {
	if !RetryableStatus(response.StatusCode) {
		return reconnect.Permanent(failure)
	}
	if response.StatusCode != http.StatusTooManyRequests {
		return failure
	}
	delay, ok := retryAfter(response.Header.Get(headerRetryAfter), time.Now())
	if !ok {
		return failure
	}
	return errors.Join(failure, reconnect.RetryAfter(delay))
}

func retryAfter(value string, now time.Time) (time.Duration, bool) {
	value = strings.TrimSpace(value)
	if seconds, err := strconv.Atoi(value); err == nil {
		return time.Duration(min(seconds, int(retryMaximum/time.Second))) * time.Second, seconds > 0
	}
	at, err := http.ParseTime(value)
	if err != nil {
		return 0, false
	}
	delay := min(at.Sub(now), retryMaximum)
	return delay, delay > 0
}

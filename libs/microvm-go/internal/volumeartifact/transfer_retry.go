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

package volumeartifact

import (
	"context"
	"net/http"
	"time"

	"github.com/snapflowio/microvm-go/internal/retry"
)

const (
	transferAttempts     = 5
	transferRetryInitial = time.Second
	transferRetryMaximum = 30 * time.Second
	transferRetryFactor  = 2
	transferRetryJitter  = 0.2
)

func transferSchedule() retry.Schedule {
	return retry.Exponential(transferRetryInitial, transferRetryMaximum, transferRetryFactor, transferRetryJitter)
}

func retryTransfer[T any](ctx context.Context, operation func() (T, error)) (T, error) {
	return retry.Do(ctx, transferAttempts, transferSchedule(), func() (T, error) {
		result, err := operation()
		if err != nil && ctx.Err() != nil {
			return result, retry.Permanent(err)
		}
		return result, err
	})
}

func retryableStatus(statusCode int) bool {
	return statusCode >= http.StatusInternalServerError ||
		statusCode == http.StatusRequestTimeout ||
		statusCode == http.StatusTooManyRequests
}

func classifyStatus(statusCode int, err error) error {
	if retryableStatus(statusCode) {
		return err
	}
	return retry.Permanent(err)
}

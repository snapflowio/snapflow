// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"
	"log/slog"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	retryMinimumDelay = time.Second
	retryMaximumDelay = 30 * time.Second
	retryFactor       = 2
	retryJitter       = 0.2
)

type RetryObserver func(delay time.Duration)

func retryBackoff() reconnect.Backoff {
	return reconnect.Backoff{
		Minimum: retryMinimumDelay,
		Maximum: retryMaximumDelay,
		Factor:  retryFactor,
		Jitter:  retryJitter,
	}
}

func Retry[T any](ctx context.Context, onRetry RetryObserver, attempt func() (T, error)) (T, error) {
	var none T
	backoff := retryBackoff()
	for {
		result, err := attempt()
		if err == nil {
			return result, nil
		}
		if ctx.Err() != nil {
			return none, ctx.Err()
		}
		if !apierror.IsRetryable(err) {
			return none, err
		}
		delay := backoff.Next()
		slog.WarnContext(ctx, "The control plane is unavailable; retrying", "error", err, "retry_in", delay)
		if onRetry != nil {
			onRetry(delay)
		}
		if !reconnect.Wait(ctx, delay) {
			return none, ctx.Err()
		}
	}
}

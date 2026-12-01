// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package proxy

import (
	"context"
	"errors"
	"net"
	"syscall"
	"time"
)

const (
	acceptRetryInitialDelay = 5 * time.Millisecond
	acceptRetryMaximumDelay = time.Second
	acceptRetryGrowth       = 2
)

type AcceptRetry struct {
	delay time.Duration
}

func (retry *AcceptRetry) Wait(ctx context.Context, err error) bool {
	if !transientAcceptError(err) {
		return false
	}
	retry.delay = min(max(retry.delay*acceptRetryGrowth, acceptRetryInitialDelay), acceptRetryMaximumDelay)
	timer := time.NewTimer(retry.delay)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return false
	case <-timer.C:
		return true
	}
}

func (retry *AcceptRetry) Reset() {
	retry.delay = 0
}

func transientAcceptError(err error) bool {
	if errors.Is(err, net.ErrClosed) {
		return false
	}
	var networkErr net.Error
	if errors.As(err, &networkErr) && networkErr.Timeout() {
		return true
	}
	return errors.Is(err, syscall.EMFILE) ||
		errors.Is(err, syscall.ENFILE) ||
		errors.Is(err, syscall.ENOBUFS) ||
		errors.Is(err, syscall.ENOMEM)
}

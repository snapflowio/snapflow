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

package reconnect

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
	backoff Backoff
}

func NewAcceptRetry() *AcceptRetry {
	return &AcceptRetry{backoff: Backoff{
		Minimum: acceptRetryInitialDelay,
		Maximum: acceptRetryMaximumDelay,
		Factor:  acceptRetryGrowth,
	}}
}

func (retry *AcceptRetry) Wait(ctx context.Context, err error) bool {
	return transientAcceptError(err) && Wait(ctx, retry.backoff.Next())
}

func (retry *AcceptRetry) Reset() {
	retry.backoff.Reset()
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

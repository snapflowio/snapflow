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

package vm

import (
	"context"
	"errors"
	"net/http"
	"os"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

func retryableGuestError(err error) bool {
	var problem *guest.ControlProblem
	return !errors.As(err, &problem) || problem.Retryable
}

func retryVsockHandshake(ctx context.Context, process cloudhypervisor.Process, operation func(context.Context) error) error {
	retryCtx, cancel := context.WithTimeout(ctx, guestReadinessTimeout)
	defer cancel()
	return process.RetryWhileRunning(
		retryCtx,
		func() error { return operation(retryCtx) },
		retryableVsockHandshakeError,
	)
}

func retryableVsockHandshakeError(err error) bool {
	if errors.Is(err, vmsocket.ErrHandshakeClosed) ||
		errors.Is(err, vmsocket.ErrHandshakeTimeout) ||
		errors.Is(err, os.ErrDeadlineExceeded) {
		return true
	}
	return vmsocket.RequestTimedOut(err)
}

func controlCredentialRejected(err error) bool {
	var problem *guest.ControlProblem
	return errors.As(err, &problem) && problem.Status == http.StatusUnauthorized
}

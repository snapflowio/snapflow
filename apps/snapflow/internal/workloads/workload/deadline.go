// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"context"
	"errors"
	"fmt"
	"time"
)

var ErrOperationDeadline = errors.New("the operation ran past its time limit")

func WithOperationDeadline(ctx context.Context, timeout time.Duration) (context.Context, context.CancelFunc) {
	return context.WithTimeoutCause(ctx, timeout, ErrOperationDeadline)
}

func OperationResult(ctx context.Context, err error) error {
	if err == nil || errors.Is(err, ErrOperationDeadline) || !errors.Is(context.Cause(ctx), ErrOperationDeadline) {
		return err
	}
	return fmt.Errorf("%w: %w", ErrOperationDeadline, err)
}

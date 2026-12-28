// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"

	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
)

func (daemon *Daemon) reserveGPUs(ctx context.Context) {
	gpus, err := preflight.DetectGPUs(ctx, daemon.logger)
	if err == nil {
		err = hostservice.ReserveGPUs(ctx, daemon.currentHostSettings().RentGPU && len(gpus) > 0)
	}
	if err != nil {
		daemon.logger.ErrorContext(ctx, "Failed to change which drivers may use this computer's GPUs", "error", err)
	}
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"time"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/snapflow/internal/foundation/systemd"
)

const (
	sandboxVMMStopAllowance = 15 * time.Second
	sandboxDrainBudget      = guest.MaximumWorkloadStopGrace + guest.WorkloadDrainResponseMargin + sandboxVMMStopAllowance
	disabledUnitFileState   = "disabled"
	drainingSandboxesStatus = "stopping sandboxes"
)

func (daemon *Daemon) drainSandboxes(ctx context.Context, runtime runtimeShutdown) {
	if !daemon.serviceDisabled(ctx) {
		return
	}
	daemon.notify(systemd.Status(drainingSandboxesStatus))
	drainContext, cancel := context.WithTimeout(ctx, sandboxDrainBudget)
	defer cancel()
	startedAt := time.Now()
	stopped, err := runtime.StopRunning(drainContext)
	if err != nil {
		daemon.logger.WarnContext(ctx, "Some sandboxes did not stop gracefully before the service stopped", "sandboxes", stopped, "error", err)
		return
	}
	daemon.logger.InfoContext(ctx, "Stopped the running sandboxes before the service stopped", "sandboxes", stopped, "duration", time.Since(startedAt))
}

func (daemon *Daemon) serviceDisabled(ctx context.Context) bool {
	if daemon.cfg.Profile.Name == deployment.Development {
		return false
	}
	state, err := systemd.State(ctx, systemd.ServiceUnit)
	if err != nil {
		daemon.logger.WarnContext(ctx, "Could not read whether the Snapflow service is disabled; leaving sandboxes running", "error", err)
		return false
	}
	return state.UnitFileState == disabledUnitFileState
}

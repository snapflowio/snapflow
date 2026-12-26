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
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/install"
)

const (
	workloadVMMStopAllowance = 15 * time.Second
	workloadDrainBudget      = guest.MaximumWorkloadStopGrace + guest.GPUReleaseTimeout + guest.WorkloadDrainResponseMargin + workloadVMMStopAllowance
	drainingWorkloadsStatus  = "stopping workloads"
)

func (daemon *Daemon) drainWorkloads(ctx context.Context, runtime runtimeShutdown) {
	if !daemon.serviceDisabled(ctx) && !daemon.guestProtocolReplaced(ctx) {
		return
	}
	daemon.reportStatus(drainingWorkloadsStatus)
	drainContext, cancel := context.WithTimeout(ctx, workloadDrainBudget)
	defer cancel()
	startedAt := time.Now()
	stopped, err := runtime.StopRunning(drainContext)
	if err != nil {
		daemon.logger.WarnContext(ctx, "Some workloads did not stop gracefully before the service stopped", "workloads", stopped, "error", err)
		return
	}
	daemon.logger.InfoContext(ctx, "Stopped the running workloads before the service stopped", "workloads", stopped, "duration", time.Since(startedAt))
}

func (daemon *Daemon) guestProtocolReplaced(ctx context.Context) bool {
	replaced, err := install.ReplacingGuestProtocol(daemon.cfg.Profile)
	if err != nil {
		daemon.logger.WarnContext(ctx, "Could not read whether the update replaces the guest protocol; leaving workloads running", "error", err)
		return false
	}
	return replaced
}

func (daemon *Daemon) serviceDisabled(ctx context.Context) bool {
	if daemon.cfg.Profile.Name == deployment.Development {
		return false
	}
	state, err := hostservice.State(ctx, hostservice.ServiceUnit)
	if err != nil {
		daemon.logger.WarnContext(ctx, "Could not read whether the Snapflow service is disabled; leaving workloads running", "error", err)
		return false
	}
	return state.UnitFileState == hostservice.DisabledUnitFileState
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"fmt"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/common-go/pkg/elevation"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
)

func (daemon *Daemon) retire(ctx context.Context) {
	daemon.logger.WarnContext(ctx, "This machine was removed in the dashboard; disabling the Snapflow service")
	if err := daemon.disableServices(ctx); err != nil {
		daemon.logger.ErrorContext(ctx, "Failed to disable the Snapflow service; run `"+elevation.CommandPrefix+"snapflow uninstall`", "error", err)
	}
}

func (daemon *Daemon) retireRevoked(ctx context.Context) {
	daemon.logger.WarnContext(ctx, "This machine was revoked and its keys erased; disabling the Snapflow service until it is enrolled again")
	if err := daemon.disableServices(ctx); err != nil {
		daemon.logger.ErrorContext(ctx, "Failed to disable the Snapflow service; run `"+elevation.CommandPrefix+"snapflow uninstall`", "error", err)
	}
}

func (daemon *Daemon) disableServices(ctx context.Context) error {
	if daemon.cfg.Profile.Name == deployment.Development {
		return nil
	}
	units := []string{hostservice.UpdateTimerUnit, hostservice.ServiceUnit}
	if err := hostservice.Disable(ctx, units...); err != nil {
		return fmt.Errorf("disable the Snapflow services: %w", err)
	}
	if err := hostservice.QueueStop(ctx, append(units, hostservice.WorkloadUnits()...)...); err != nil {
		return fmt.Errorf("stop the Snapflow services: %w", err)
	}
	return nil
}

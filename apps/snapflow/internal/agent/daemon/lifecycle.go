// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"errors"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/systemd"
	"github.com/snapflowio/snapflow/internal/network/control"
)

const (
	preparationTimeout  = 15 * time.Minute
	startupFailureGrace = time.Minute
	servingStatus       = "serving sandboxes"
)

func (daemon *Daemon) run(ctx context.Context) error {
	ready, err := daemon.bootstrap(ctx)
	if err != nil {
		return daemon.startupFailed(ctx, err)
	}
	dataplaneContext, stopDataplane := context.WithCancel(context.WithoutCancel(ctx))
	defer stopDataplane()
	preparationContext, cancelPreparation := context.WithTimeout(ctx, preparationTimeout)
	defer cancelPreparation()
	daemon.notify(systemd.ExtendTimeout(preparationTimeout + startupFailureGrace))
	prepared, err := daemon.assemble(preparationContext, dataplaneContext, ready)
	if err != nil {
		stopDataplane()
		return daemon.startupFailed(ctx, err)
	}
	dataplane := startStage(dataplaneContext, prepared.dataplane)
	if err := prepared.health.ReportReady(preparationContext); err != nil {
		return daemon.abortStartup(ctx, dataplane, prepared.runtime, phaseError(PhasePublishReady, err))
	}
	cancelPreparation()
	daemon.notify(systemd.Status(servingStatus))
	intake := startStage(dataplaneContext, prepared.intake)
	daemon.supervise(ctx, dataplane, intake, prepared.runtime)
	shutdown, cancelShutdown := daemon.shutdownContext(ctx)
	defer cancelShutdown()
	daemon.notifyStopping()
	return daemon.drained(ctx, daemon.drain(shutdown, dataplane, intake, prepared.runtime))
}

func (daemon *Daemon) shutdownContext(ctx context.Context) (context.Context, context.CancelFunc) {
	return context.WithTimeout(context.WithoutCancel(ctx), daemon.stopTimeout)
}

func (daemon *Daemon) drained(ctx context.Context, failure error) error {
	switch {
	case errors.Is(failure, control.ErrMachineRemoved):
		daemon.retire(ctx)
	case errors.Is(failure, control.ErrRestartRequired):
		daemon.logger.Info("Restarting the Snapflow service to apply new settings", "reason", failure)
	case failure != nil:
		daemon.logger.Error("Snapflow service ended", "error", failure)
	default:
		daemon.logger.Info("Shutdown complete")
	}
	return failure
}

func (daemon *Daemon) supervise(ctx context.Context, dataplane, intake *stage, probe healthProbe) {
	dog := daemon.startWatchdog()
	defer dog.stop()
	for {
		select {
		case <-ctx.Done():
			daemon.logger.Info("Signal received, shutting down")
			return
		case <-dataplane.Done():
			return
		case <-intake.Done():
			return
		case <-dog.ticks():
			daemon.ping(ctx, dog, probe)
		}
	}
}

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
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const startupFailureReason = "Snapflow startup did not complete phase: "

type runtimeShutdown interface {
	StopRunning(ctx context.Context) (int, error)
	Shutdown(ctx context.Context) error
}

func (daemon *Daemon) drain(ctx context.Context, dataplane, intake *stage, runtime runtimeShutdown) error {
	intakeFailure := intake.stop()
	daemon.publishFinalReadiness(ctx, apiclient.MachineReadinessStateDraining, "")
	daemon.drainWorkloads(ctx, runtime)
	dataplaneFailure := dataplane.stop()
	return errors.Join(dataplaneFailure, intakeFailure, daemon.shutdownRuntime(ctx, runtime))
}

func (daemon *Daemon) shutdownRuntime(ctx context.Context, runtime runtimeShutdown) error {
	if err := runtime.Shutdown(ctx); err != nil {
		return fmt.Errorf("shut down the microVM runtime: %w", err)
	}
	return nil
}

func (daemon *Daemon) startupFailed(ctx context.Context, err error) error {
	if ctx.Err() != nil {
		daemon.publishFinalReadiness(ctx, apiclient.MachineReadinessStateDraining, "")
		daemon.logger.Info("Snapflow startup canceled", "error", err)
		return nil
	}
	switch {
	case errors.Is(err, control.ErrMachineRemoved):
		daemon.retire(ctx)
		return err
	case errors.Is(err, errMachineRevoked):
		daemon.retireRevoked(ctx)
		return err
	case errors.Is(err, control.ErrRestartRequired):
		daemon.logger.Info("Restarting the Snapflow service", "reason", err)
		return err
	}
	if failed, ok := errors.AsType[*PhaseError](err); ok {
		daemon.publishFinalReadiness(ctx, apiclient.MachineReadinessStateFailed, startupFailureReason+string(failed.Phase))
	}
	daemon.logger.Error("Snapflow startup failed", "error", microvm.Detail(err))
	return err
}

func (daemon *Daemon) abortStartup(ctx context.Context, dataplane *stage, runtime runtimeShutdown, err error) error {
	result := daemon.startupFailed(ctx, err)
	shutdown, cancelShutdown := daemon.shutdownContext(ctx)
	defer cancelShutdown()
	if failure := errors.Join(dataplane.stop(), daemon.shutdownRuntime(shutdown, runtime)); failure != nil {
		daemon.logger.Warn("Snapflow service ended during startup", "error", failure)
	}
	return result
}

func (daemon *Daemon) publishFinalReadiness(ctx context.Context, state apiclient.MachineReadinessState, reason string) {
	if daemon.client == nil {
		return
	}
	if err := reportReadiness(context.WithoutCancel(ctx), daemon.client, daemon.version, state, reason); err != nil {
		daemon.logger.Warn("Failed to publish final machine readiness", "state", state, "error", err)
	}
}

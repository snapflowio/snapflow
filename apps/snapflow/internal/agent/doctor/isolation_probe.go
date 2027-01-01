// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package doctor

import (
	"context"
	"errors"
	"log/slog"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
)

const (
	isolationCheckPrefix        = "isolation-"
	isolationBlockedByWorkloads = "workloads-running"

	isolationProbeDetail      = "stand-in guests in two throwaway workload networks met every network boundary"
	reachableDetail           = "guest reaches "
	blockedDetail             = "guest cannot reach "
	isolationBoundaryFix      = "do not run workloads on this machine; a workload network boundary is open. "
	isolationUpdateFix        = "update Snapflow and rerun the probe, and report the output of `snapflow doctor --isolation --json` if it persists"
	isolationWorkloadsRunning = "stop Snapflow so no workload is running, then "
)

func (report *Diagnosis) checkIsolationProbe(ctx context.Context, cfg *config.Config, run bool) {
	rerun := text.Run(text.ProfileCommand(text.CommandDoctorIsolation, string(cfg.Profile.Name)))
	if !run {
		report.add(CheckIsolationProbe, false, errIsolationProbeNotRun, "", isolationNotRunFix+rerun)
		return
	}
	outcomes, err := probeBoundaries(ctx, cfg)
	for _, outcome := range outcomes {
		report.add(isolationCheckPrefix+outcome.Boundary, true, outcome.Err, boundaryDetail(outcome), boundaryRemediation(outcome))
	}
	if err == nil {
		return
	}
	remediation := isolationUpdateFix
	if errors.Is(err, microvm.ErrInstancesRunning) {
		remediation = isolationWorkloadsRunning + rerun
	}
	report.add(CheckIsolationProbe, true, err, isolationProbeDetail, remediation)
}

func probeBoundaries(ctx context.Context, cfg *config.Config) ([]preflight.IsolationOutcome, error) {
	settings, err := state.LoadHostSettings(cfg.Machine.StateDirectory)
	if err != nil {
		return nil, err
	}
	return preflight.ProbeIsolation(ctx, preflight.IsolationConfig{
		DataDir:             cfg.Runtime.DataDirectory,
		MachineServicePorts: cfg.Runtime.MachineServicePorts,
		PublicAddresses:     settings.PublicAddresses,
		EdgeAddresses:       settings.EdgeAddresses,
		Logger:              slog.Default(),
	})
}

func ProveIsolation(ctx context.Context, cfg *config.Config) (blockedBy string, err error) {
	var report Diagnosis
	isolation := report.selectIsolation(cfg)
	report.addRequirements(ctx, cfg, isolation, hostservice.RunningService)
	report.checkMachineIsolation(ctx, isolation, true)
	for _, check := range report.Checks {
		if check.Status == CheckFailed {
			return check.Name, errors.New(check.Detail)
		}
	}
	outcomes, err := probeBoundaries(ctx, cfg)
	if ctx.Err() != nil {
		return "", errors.Join(err, ctx.Err())
	}
	for _, outcome := range outcomes {
		if outcome.Err != nil {
			return outcome.Boundary, errors.Join(outcome.Err, err)
		}
	}
	if errors.Is(err, microvm.ErrInstancesRunning) {
		return isolationBlockedByWorkloads, err
	}
	return "", err
}

func boundaryDetail(outcome preflight.IsolationOutcome) string {
	if outcome.Reachable {
		return reachableDetail + outcome.Target
	}
	return blockedDetail + outcome.Target
}

func boundaryRemediation(outcome preflight.IsolationOutcome) string {
	if outcome.Boundary == preflight.BoundaryInternet {
		return isolationInternetFix
	}
	return isolationBoundaryFix + isolationUpdateFix
}

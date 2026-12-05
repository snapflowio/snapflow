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
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
)

const (
	CheckIsolationProbe  = "isolation-probe"
	isolationCheckPrefix = "isolation-"

	isolationProbeDetail      = "stand-in guests in two sandbox namespaces met every network boundary"
	reachableDetail           = "guest reaches "
	blockedDetail             = "guest cannot reach "
	isolationBoundaryFix      = "do not serve sandboxes from this machine; a sandbox network boundary is open. "
	isolationUpdateFix        = "update Snapflow and rerun the probe, and report the output of `snapflow doctor --isolation --json` if it persists"
	isolationInternetFix      = "check the machine's internet access and that no machine firewall drops traffic forwarded from sfh* interfaces"
	isolationSandboxesRunning = "stop Snapflow so no sandbox is running, then "
)

var errIsolationProbeNotRun = errors.New("not run; it builds throwaway sandbox networks, so it only runs on request")

func (report *Diagnosis) checkIsolationProbe(ctx context.Context, cfg *config.Config, run bool) {
	rerun := text.Run(text.ProfileCommand(text.CommandDoctorIsolation, string(cfg.Profile.Name)))
	if !run {
		report.add(CheckIsolationProbe, false, errIsolationProbeNotRun, "", isolationSandboxesRunning+rerun)
		return
	}
	settings, err := state.LoadHostSettings(cfg.Machine.StateDirectory)
	if err != nil {
		report.add(CheckIsolationProbe, true, err, isolationProbeDetail, isolationUpdateFix)
		return
	}
	outcomes, err := preflight.ProbeIsolation(ctx, preflight.IsolationConfig{
		MachineServicePorts: cfg.Runtime.MachineServicePorts,
		PublicAddresses:     settings.PublicAddresses,
		Logger:              slog.Default(),
	})
	for _, outcome := range outcomes {
		report.add(isolationCheckPrefix+outcome.Boundary, true, outcome.Err, boundaryDetail(outcome), boundaryRemediation(outcome))
	}
	if err == nil {
		return
	}
	remediation := isolationUpdateFix
	if errors.Is(err, microvm.ErrInstancesRunning) {
		remediation = isolationSandboxesRunning + rerun
	}
	report.add(CheckIsolationProbe, true, err, isolationProbeDetail, remediation)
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

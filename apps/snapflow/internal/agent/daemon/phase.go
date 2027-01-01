// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import "fmt"

type Phase string

const (
	PhaseAcquireLease          Phase = "acquire Snapflow process lease"
	PhaseReadStopTimeout       Phase = "read the service stop timeout"
	PhaseLoadRelease           Phase = "validate active release"
	PhaseApplySettings         Phase = "apply the host settings"
	PhasePreflight             Phase = "check the machine's requirements"
	PhaseOpenState             Phase = "open Snapflow state"
	PhaseLoadIdentity          Phase = "load machine identity"
	PhaseCreateSession         Phase = "create machine session"
	PhaseCheckStanding         Phase = "check the machine's standing with Snapflow"
	PhaseOpenRuntime           Phase = "open the workload runtime"
	PhasePrepareRuntime        Phase = "prepare the workload runtime"
	PhasePrepareSSHGateway     Phase = "prepare SSH gateway"
	PhasePrepareTunnels        Phase = "prepare Edge tunnels"
	PhasePrepareUsage          Phase = "prepare usage reporting"
	PhasePrepareSnapshots      Phase = "prepare snapshot inventory"
	PhasePrepareConvergence    Phase = "prepare workload convergence"
	PhasePrepareSettlement     Phase = "prepare payment holds"
	PhasePrepareHealth         Phase = "prepare health reporting"
	PhasePrepareMachineReports Phase = "prepare machine reports and host settings"
	PhasePrepareExecutor       Phase = "prepare job executor"
	PhasePrepareAPI            Phase = "prepare Snapflow API"
	PhasePublishReady          Phase = "publish ready healthcheck"
)

type PhaseError struct {
	Phase Phase
	Err   error
}

func (err *PhaseError) Error() string {
	return fmt.Sprintf("%s: %v", err.Phase, err.Err)
}

func (err *PhaseError) Unwrap() error { return err.Err }

func phaseError(phase Phase, err error) error {
	return &PhaseError{Phase: phase, Err: err}
}

type startupStep struct {
	phase Phase
	run   func() error
}

func (daemon *Daemon) runSteps(steps []startupStep) error {
	for _, step := range steps {
		daemon.reportStatus(string(step.phase))
		if err := step.run(); err != nil {
			return phaseError(step.phase, err)
		}
	}
	return nil
}

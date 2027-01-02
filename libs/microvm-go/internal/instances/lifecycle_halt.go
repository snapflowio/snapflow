// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package instances

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

type haltOutcome struct {
	quiesced    bool
	termination *guest.Termination
	stopErr     error
}

func (m *Manager) haltInstanceVMM(
	ctx context.Context,
	metadata *instancestore.Record,
	previous instancestore.Record,
	options microvm.StopRequest,
	timer *vm.PhaseTimer,
) (haltOutcome, error) {
	instance := m.launcher.VM(records.VMSpec(*metadata))
	process := instance.Process(ctx)
	running := process.Running()
	outcome := haltOutcome{quiesced: !options.Force && running}
	awakened := false
	if err := timer.Time(stopQuiescePhase, func() error {
		var quiesceErr error
		outcome.termination, awakened, quiesceErr = m.quiesceBeforeStop(ctx, *metadata, previous.State, options, outcome.quiesced, timer)
		return quiesceErr
	}); err != nil {
		if awakened && instance.Running(ctx) {
			return haltOutcome{}, m.resumeFailedStop(ctx, metadata, previous, err)
		}
		return haltOutcome{}, m.revertFailedStop(ctx, instance, metadata, previous, err)
	}
	if !running && !options.Force {
		outcome.termination = m.exitedWorkloadTermination(ctx, metadata, previous.State)
	}
	stopErr := timer.Time(stopVMMPhase, func() error {
		if outcome.quiesced {
			return instance.Kill(ctx, process)
		}
		return instance.Stop(ctx, options)
	})
	if stopErr == nil || !instance.Running(ctx) {
		outcome.stopErr = stopErr
		return outcome, nil
	}
	if errors.Is(stopErr, vmm.ErrExitPending) {
		return outcome, stopErr
	}
	if !outcome.quiesced {
		return outcome, m.revertFailedStop(ctx, instance, metadata, previous, stopErr)
	}
	return outcome, m.resumeFailedStop(ctx, metadata, previous, stopErr)
}

func (m *Manager) resumeFailedStop(ctx context.Context, metadata *instancestore.Record, previous instancestore.Record, cause error) error {
	ctx = context.WithoutCancel(ctx)
	resumeErr := m.resumeGuestAfterSnapshot(ctx, *metadata)
	metadata.RestartStatus = previous.RestartStatus
	revertErr := m.PersistState(metadata, microvm.StateStarted)
	if resumeErr == nil && revertErr == nil && previous.State == microvm.StatePaused {
		revertErr = m.pauseLocked(ctx, metadata.ID)
	}
	return errors.Join(
		cause,
		annotate("resume guest after failed stop", resumeErr),
		annotate("restore the instance state after a failed stop", revertErr),
	)
}

func (m *Manager) quiesceBeforeStop(
	ctx context.Context,
	metadata instancestore.Record,
	runtimeState microvm.State,
	options microvm.StopRequest,
	graceful bool,
	timer *vm.PhaseTimer,
) (termination *guest.Termination, awakened bool, err error) {
	if options.Force {
		m.forceKillWorkload(ctx, metadata, runtimeState)
		m.volumes.FlushBestEffort(ctx, m.volumeInstance(metadata), runtimeState, operationForceStopVolumes)
		return forceStoppedTermination(), false, nil
	}
	if !graceful {
		return nil, false, nil
	}
	instance := m.launcher.VM(records.VMSpec(metadata))
	if runtimeState != microvm.StateStarted {
		if _, err := instance.ResumeIfPaused(ctx); err != nil {
			return nil, false, fmt.Errorf("resume the VM before quiesce: %w", err)
		}
		awakened = true
	}
	if err := timer.Time(stopDrainPhase, func() error {
		var drainErr error
		termination, drainErr = m.drainWorkload(ctx, metadata, options)
		return drainErr
	}); err != nil {
		return nil, awakened, err
	}
	if !instance.Running(ctx) {
		return termination, awakened, nil
	}
	if err := m.prepareGuestForSnapshot(ctx, metadata); err != nil {
		m.logger.WarnContext(ctx, "could not quiesce the guest filesystems before the stop; stopping the VM anyway", "instance_id", metadata.ID, "error", err)
	}
	return termination, awakened, nil
}

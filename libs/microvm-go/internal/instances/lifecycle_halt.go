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
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

type haltOutcome struct {
	quiesced    bool
	termination *guest.Termination
	stopErr     error
}

func (m *Manager) haltInstanceVMM(
	ctx context.Context,
	metadata *instancestore.Record,
	runtimeState microvm.State,
	options microvm.StopRequest,
	timer *vm.PhaseTimer,
) (haltOutcome, error) {
	instance := m.launcher.VM(vmSpec(*metadata))
	process := instance.Process(ctx)
	running := process.Running()
	outcome := haltOutcome{quiesced: !options.Force && running}
	if err := timer.Time(stopQuiescePhase, func() error {
		var quiesceErr error
		outcome.termination, quiesceErr = m.quiesceBeforeStop(ctx, *metadata, runtimeState, options, outcome.quiesced, timer)
		return quiesceErr
	}); err != nil {
		return haltOutcome{}, m.revertFailedStop(ctx, instance, metadata, runtimeState, err)
	}
	if !running && !options.Force {
		outcome.termination = m.exitedWorkloadTermination(ctx, metadata, runtimeState)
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
	if errors.Is(stopErr, cloudhypervisor.ErrExitPending) {
		return outcome, stopErr
	}
	if !outcome.quiesced {
		return outcome, m.revertFailedStop(ctx, instance, metadata, runtimeState, stopErr)
	}
	resumeErr := m.resumeGuestAfterSnapshot(context.WithoutCancel(ctx), *metadata)
	revertErr := m.PersistState(metadata, microvm.StateStarted)
	if resumeErr == nil && revertErr == nil && runtimeState == microvm.StatePaused {
		revertErr = m.pauseLocked(context.WithoutCancel(ctx), metadata.ID)
	}
	return outcome, errors.Join(
		stopErr,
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
) (*guest.Termination, error) {
	if options.Force {
		m.forceKillWorkload(ctx, metadata, runtimeState)
		m.volumes.FlushBestEffort(ctx, m.volumeInstance(metadata), runtimeState, operationForceStopVolumes)
		return forceStoppedTermination(), nil
	}
	if !graceful {
		return nil, nil
	}
	instance := m.launcher.VM(vmSpec(metadata))
	resumed := false
	if runtimeState != microvm.StateStarted {
		var err error
		if resumed, err = instance.ResumeIfPaused(ctx); err != nil {
			return nil, fmt.Errorf("resume the VM before quiesce: %w", err)
		}
	}
	var termination *guest.Termination
	if err := timer.Time(stopDrainPhase, func() error {
		termination = m.drainWorkload(ctx, metadata, options)
		return nil
	}); err != nil {
		return nil, err
	}
	if !instance.Running(ctx) {
		return termination, nil
	}
	if err := m.prepareGuestForSnapshot(ctx, metadata); err != nil {
		quiesceErr := fmt.Errorf("quiesce guest filesystem before stop: %w", err)
		if resumed {
			return nil, errors.Join(quiesceErr, annotate("pause the VM again after a failed quiesce", instance.Pause(context.WithoutCancel(ctx))))
		}
		return nil, quiesceErr
	}
	return termination, nil
}

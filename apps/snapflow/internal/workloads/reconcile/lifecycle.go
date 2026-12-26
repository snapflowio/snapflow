// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	operationImages      = "images"
	operationMaterialize = "materialize"
	operationAdopt       = "adopt"
	operationRecover     = "recover"
	operationStart       = "start"
	operationResume      = "resume"
	operationReady       = "ready"
	operationStop        = "stop"
	operationPause       = "pause"
	operationStandby     = "standby"
	operationResize      = "resize"
	operationNetwork     = "network"
	operationDestroy     = "destroy"
	operationWipe        = "wipe"
)

func settledStates() map[microvm.State]bool {
	return map[microvm.State]bool{
		microvm.StateStarted: true,
		microvm.StateStopped: true,
		microvm.StatePaused:  true,
		microvm.StateStandby: true,
		microvm.StateError:   true,
	}
}

func suspended(current microvm.State) bool {
	return current == microvm.StatePaused || current == microvm.StateStandby
}

func (run *run) act(ctx context.Context, observation *microvm.Observation) error {
	if run.desired.Lifecycle == apiclient.WorkloadLifecycleDestroyed {
		return run.destroy(ctx, observation)
	}
	if observation == nil {
		return run.materialize(ctx)
	}
	if restoresOver(*observation, run.desired) {
		if err := run.wipe(ctx, observation.Identity.AssignmentGeneration); err != nil {
			return err
		}
		return run.materialize(ctx)
	}
	current := observation.Info.State
	if !settledStates()[current] {
		return fmt.Errorf("%w: the workload runtime is %s", errRetry, current)
	}
	if err := run.adopt(ctx, observation.Identity.AssignmentGeneration); err != nil {
		return err
	}
	return run.reconcile(ctx, observation.Info)
}

func (run *run) materialize(ctx context.Context) error {
	if run.record.Materialized && run.record.AssignmentGeneration == run.assignment.Generation {
		return runtimeMissingError{}
	}
	secrets, err := run.secrets(ctx)
	if err != nil {
		return err
	}
	defer discardSecrets(secrets)
	defer run.prepare(ctx)()
	release, err := run.ensureImages(ctx)
	if err != nil {
		return err
	}
	defer release()
	lifecycle := run.desired.Lifecycle
	start := lifecycle != apiclient.WorkloadLifecycleStopped && !run.held
	var started vmruntime.StartResult
	if err := run.step(operationMaterialize, func() error {
		var materializeErr error
		started, materializeErr = run.converger.runtime.Materialize(ctx, vmruntime.MaterializeRequest{
			Assignment: run.assignment, Kind: run.desired.Kind, Spec: &run.desired.Spec, Secrets: secrets, Start: start,
			MachineCanary: run.local != nil,
		})
		return materializeErr
	}); err != nil {
		return err
	}
	run.record.AssignmentGeneration = run.assignment.Generation
	run.record.Materialized = true
	if started.DaemonVersion != "" {
		run.record.DaemonVersion = started.DaemonVersion
	}
	if start && lifecycle == apiclient.WorkloadLifecyclePaused && !started.WorkloadExited {
		if err := run.step(operationStandby, func() error { return run.converger.runtime.Standby(ctx, run.assignment) }); err != nil {
			return err
		}
	}
	run.sample()
	return nil
}

func restoresOver(observation microvm.Observation, desired *apiclient.DesiredWorkload) bool {
	backup := workload.Optional(desired.RestoreFromBackup)
	return backup != "" && !slices.Contains(observation.Images, backup)
}

func (run *run) wipe(ctx context.Context, observed int) error {
	if err := run.step(operationWipe, func() error {
		return run.converger.runtime.Destroy(ctx, run.assignment.WorkloadID)
	}); err != nil {
		return fmt.Errorf("wipe the copy of assignment generation %d: %w", observed, err)
	}
	run.record.Materialized = false
	return nil
}

func (run *run) adopt(ctx context.Context, observed int) error {
	if run.record.Materialized && run.record.AssignmentGeneration == run.assignment.Generation {
		return nil
	}
	superseding := observed < run.assignment.Generation
	if superseding {
		run.flush(ctx, observed)
	}
	if err := run.step(operationAdopt, func() error { return run.converger.runtime.Adopt(ctx, run.assignment) }); err != nil {
		if errors.Is(err, microvm.ErrStaleAssignment) {
			return fmt.Errorf("%w: %w", errSuperseded, err)
		}
		return err
	}
	run.record.AssignmentGeneration = run.assignment.Generation
	run.record.Materialized = true
	if superseding {
		run.sample()
	}
	return nil
}

type pendingSpec struct {
	resize  bool
	network bool
}

func (run *run) reconcile(ctx context.Context, info microvm.Info) error {
	current := info.State
	if run.recovery != nil {
		if run.bootsAfterRecovery() {
			secrets, err := run.secrets(ctx)
			if err != nil {
				return err
			}
			defer discardSecrets(secrets)
			run.prefetched = &prefetchedSecrets{secrets: secrets}
		}
		if err := run.step(operationRecover, func() error {
			return run.converger.runtime.Recover(ctx, run.assignment, &run.desired.Spec)
		}); err != nil {
			return err
		}
		current = microvm.StateStopped
	}
	pending := pendingSpec{
		resize:  resourcesDiffer(info, &run.desired.Spec.Resources),
		network: run.record.SpecDigest != run.desired.SpecDigest,
	}
	switch run.desired.Lifecycle {
	case apiclient.WorkloadLifecycleStopped:
		return run.stop(ctx, current, pending)
	case apiclient.WorkloadLifecyclePaused:
		return run.standby(ctx, current)
	default:
		if run.held {
			return run.hold(ctx, current, pending)
		}
		return run.start(ctx, current, pending)
	}
}

func (run *run) hold(ctx context.Context, current microvm.State, pending pendingSpec) error {
	if current == microvm.StateStopped {
		if err := run.keepStopped(ctx); err != nil {
			return err
		}
	}
	if current == microvm.StateStarted {
		if err := run.step(operationPause, func() error { return run.converger.runtime.Pause(ctx, run.assignment) }); err != nil {
			return err
		}
		run.meter(ctx)
		current = microvm.StatePaused
	}
	if suspended(current) {
		pending.resize = false
	}
	return run.applySpec(ctx, pending)
}

func resourcesDiffer(info microvm.Info, resources *apiclient.WorkloadResources) bool {
	return info.CPUVCPUs != int64(resources.CpuQuota) ||
		!sameCPUShare(info.CPUShare, vmruntime.ToCPUShare(resources.CpuShare)) ||
		info.MemoryGiB != int64(resources.MemoryQuota) ||
		info.StorageGiB < int64(resources.StorageQuota)
}

func sameCPUShare(current, desired *microvm.CPUShare) bool {
	if current == nil || desired == nil {
		return current == desired
	}
	return *current == *desired
}

func (run *run) applySpec(ctx context.Context, pending pendingSpec) error {
	runtime := run.converger.runtime
	if pending.resize {
		if err := run.step(operationResize, func() error {
			return runtime.Resize(ctx, run.assignment, &run.desired.Spec.Resources)
		}); err != nil {
			return err
		}
	}
	if !pending.network {
		return nil
	}
	return run.step(operationNetwork, func() error {
		return runtime.UpdateNetwork(ctx, run.assignment, &run.desired.Spec.Network)
	})
}

func (run *run) start(ctx context.Context, current microvm.State, pending pendingSpec) error {
	runtime := run.converger.runtime
	cold := current != microvm.StateStarted && !suspended(current)
	if !cold {
		pending.resize = false
	}
	if err := run.applySpec(ctx, pending); err != nil {
		return err
	}
	var started vmruntime.StartResult
	var err error
	switch {
	case current == microvm.StateStarted:
		err = run.step(operationReady, func() error {
			var readyErr error
			started, readyErr = runtime.Ready(ctx, run.assignment.WorkloadID)
			return readyErr
		})
	case suspended(current):
		err = run.step(operationResume, func() error {
			var resumeErr error
			started, resumeErr = runtime.Resume(ctx, run.assignment)
			return resumeErr
		})
	default:
		started, err = run.boot(ctx)
	}
	if err != nil {
		return err
	}
	if current != microvm.StateStarted {
		run.sample()
	}
	if started.DaemonVersion != "" {
		run.record.DaemonVersion = started.DaemonVersion
	}
	return nil
}

func (run *run) bootsAfterRecovery() bool {
	switch run.desired.Lifecycle {
	case apiclient.WorkloadLifecycleStopped, apiclient.WorkloadLifecyclePaused:
		return false
	default:
		return !run.held
	}
}

func (run *run) boot(ctx context.Context) (vmruntime.StartResult, error) {
	var secrets *apiclient.WorkloadSecrets
	if run.prefetched != nil {
		secrets = run.prefetched.secrets
	} else {
		fetched, err := run.secrets(ctx)
		if err != nil {
			return vmruntime.StartResult{}, err
		}
		defer discardSecrets(fetched)
		secrets = fetched
	}
	var started vmruntime.StartResult
	err := run.step(operationStart, func() error {
		var startErr error
		started, startErr = run.converger.runtime.Start(ctx, run.assignment, vmruntime.SecretEnvironment(secrets))
		return startErr
	})
	return started, err
}

func (run *run) standby(ctx context.Context, current microvm.State) error {
	runtime := run.converger.runtime
	switch current {
	case microvm.StateStandby:
		return nil
	case microvm.StatePaused:
		if err := run.step(operationResume, func() error {
			_, resumeErr := runtime.Resume(ctx, run.assignment)
			return resumeErr
		}); err != nil {
			return err
		}
	case microvm.StateStopped:
		return run.keepStopped(ctx)
	case microvm.StateStarted:
	default:
		return fmt.Errorf("a %s workload runtime cannot be paused", current)
	}
	if err := run.step(operationStandby, func() error { return runtime.Standby(ctx, run.assignment) }); err != nil {
		return err
	}
	run.meter(ctx)
	return nil
}

func (run *run) destroy(ctx context.Context, observation *microvm.Observation) error {
	if observation == nil {
		return nil
	}
	if err := run.adopt(ctx, observation.Identity.AssignmentGeneration); err != nil {
		return err
	}
	if run.desired.Kind == apiclient.WorkloadOwnerKindService && observation.Info.State == microvm.StateStarted {
		run.stopBeforeDestroy(ctx)
	}
	run.meter(ctx)
	return run.step(operationDestroy, func() error { return run.converger.runtime.Destroy(ctx, run.assignment.WorkloadID) })
}

func (run *run) ensureImages(ctx context.Context) (func(), error) {
	var releases []func()
	release := func() {
		for _, held := range releases {
			held()
		}
	}
	err := run.step(operationImages, func() error {
		for _, ref := range podImages(&run.desired.Spec) {
			held, ensureErr := run.converger.images.Ensure(ctx, ref)
			if ensureErr != nil {
				return ensureErr
			}
			releases = append(releases, held)
		}
		return nil
	})
	if err == nil {
		return release, nil
	}
	release()
	if errors.Is(err, workload.ErrLocalImageNotHeld) {
		return nil, fmt.Errorf("%w: %w", errRetry, err)
	}
	return nil, err
}

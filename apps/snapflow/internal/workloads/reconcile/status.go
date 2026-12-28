// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const runtimeErrorReason = "the workload runtime failed"

type workloadView struct {
	workloadID string
	desired    *apiclient.DesiredWorkload
	record     *state.WorkloadConvergence
	runtime    *microvm.Observation
	converging bool
	inFlight   inFlight
}

func runtimeStates() map[microvm.State]apiclient.WorkloadRuntimeState {
	return map[microvm.State]apiclient.WorkloadRuntimeState{
		microvm.StateCreating:     apiclient.WorkloadRuntimeStateCreating,
		microvm.StateRestoring:    apiclient.WorkloadRuntimeStateCreating,
		microvm.StatePullingImage: apiclient.WorkloadRuntimeStateCreating,
		microvm.StateStarted:      apiclient.WorkloadRuntimeStateStarted,
		microvm.StateStopped:      apiclient.WorkloadRuntimeStateStopped,
		microvm.StatePaused:       apiclient.WorkloadRuntimeStatePaused,
		microvm.StateStandby:      apiclient.WorkloadRuntimeStatePaused,
		microvm.StateError:        apiclient.WorkloadRuntimeStateError,
	}
}

func observedStatus(view workloadView, observedAt time.Time, limits terminationLimits) (*apiclient.WorkloadObservedStatus, bool) {
	workloadID, err := uuid.Parse(view.workloadID)
	if err != nil {
		return nil, false
	}
	status := &apiclient.WorkloadObservedStatus{
		WorkloadId: workloadID, ObservedAt: observedAt, Containers: []apiclient.WorkloadContainerStatus{},
	}
	if view.record != nil {
		status.AssignmentGeneration = view.record.AssignmentGeneration
		status.ObservedSpecGeneration = view.record.ObservedSpecGeneration
		status.Result = view.record.Result
		status.PaymentHeld = view.record.PaymentHeld
		if view.record.DaemonVersion != "" {
			status.DaemonVersion = &view.record.DaemonVersion
		}
	} else if view.runtime != nil {
		status.AssignmentGeneration = view.runtime.Identity.AssignmentGeneration
	}
	if view.converging && view.inFlight.paymentHeld {
		status.PaymentHeld = true
	}
	state, reason, known := observedState(view)
	if !known || status.AssignmentGeneration == 0 {
		return nil, false
	}
	status.State = state
	if reason != "" {
		status.ErrorReason = &reason
		status.Recoverable = failedOnGuestStorage(view.record)
	}
	if view.runtime != nil {
		reportWorkload(status, view.runtime.Info, limits)
	}
	return status, true
}

func reportWorkload(status *apiclient.WorkloadObservedStatus, info microvm.Info, limits terminationLimits) {
	status.ForkDiskGib = int(max(info.ForkDiskGiB, 0))
	status.Containers = containerStatuses(info.Containers, limits)
	switch status.State {
	case apiclient.WorkloadRuntimeStateStarted:
		status.WorkloadReadyAt = info.WorkloadReadyAt
	case apiclient.WorkloadRuntimeStateStopped:
		if info.Termination != nil {
			status.Termination = limits.toAPI(*info.Termination)
			status.Restarting = info.RestartPolicy.Pending(info.RestartStatus, info.Termination)
		}
	default:
	}
}

func failedOnGuestStorage(record *state.WorkloadConvergence) bool {
	return record != nil && record.FailureReason != "" && record.Result != nil &&
		record.Result.ErrorCode == apiclient.JobErrorCodeGuestStorageExhausted
}

func observedState(view workloadView) (apiclient.WorkloadRuntimeState, string, bool) {
	switch {
	case view.runtime == nil && view.converging &&
		view.desired.Lifecycle != apiclient.WorkloadLifecycleDestroyed:
		return apiclient.WorkloadRuntimeStateCreating, "", true
	case view.record != nil && view.record.FailureReason != "":
		return apiclient.WorkloadRuntimeStateError, view.record.FailureReason, true
	case view.runtime != nil:
		return hostedState(view.runtime)
	case view.record == nil:
		return "", "", false
	case destroyedAt(view.desired, view.record):
		return apiclient.WorkloadRuntimeStateDestroyed, "", true
	case view.record.Materialized:
		return apiclient.WorkloadRuntimeStateMissing, "", true
	default:
		return "", "", false
	}
}

func hostedState(runtime *microvm.Observation) (apiclient.WorkloadRuntimeState, string, bool) {
	state, known := runtimeStates()[runtime.Info.State]
	if !known || !runtime.InspectionComplete {
		return "", "", false
	}
	if state != apiclient.WorkloadRuntimeStateError {
		return state, "", true
	}
	reason := ""
	if runtime.Info.Termination != nil {
		reason = strings.TrimSpace(runtime.Info.Termination.Message)
	}
	if reason == "" {
		reason = runtimeErrorReason
	}
	return state, workload.BoundedReason(reason, workload.MaximumReasonLength), true
}

func destroyedAt(desired *apiclient.DesiredWorkload, record *state.WorkloadConvergence) bool {
	return desired.Lifecycle == apiclient.WorkloadLifecycleDestroyed &&
		record.ObservedSpecGeneration >= desired.SpecGeneration
}

func containerStatuses(containers []guest.ContainerStatus, limits terminationLimits) []apiclient.WorkloadContainerStatus {
	statuses := make([]apiclient.WorkloadContainerStatus, 0, len(containers))
	for _, container := range containers {
		status := apiclient.WorkloadContainerStatus{
			Name: container.Name, State: apiclient.ContainerState(container.State),
			Restarts: container.Restarts, RestartAttempts: container.RestartAttempts,
			ReadyAt: container.ReadyAt,
		}
		if container.Termination != nil {
			status.Termination = limits.toAPI(*container.Termination)
		}
		if container.Health != "" {
			health := apiclient.ContainerHealth(container.Health)
			status.Health = &health
		}
		if container.HealthFailure != "" {
			status.HealthFailure = &container.HealthFailure
		}
		statuses = append(statuses, status)
	}
	return statuses
}

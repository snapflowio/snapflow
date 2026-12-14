// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const runtimeErrorReason = "the sandbox runtime failed"

type sandboxView struct {
	sandboxID  string
	desired    *apiclient.DesiredSandbox
	record     *state.SandboxConvergence
	runtime    *microvm.Observation
	converging bool
	inFlight   inFlight
}

func runtimeStates() map[microvm.State]apiclient.SandboxRuntimeState {
	return map[microvm.State]apiclient.SandboxRuntimeState{
		microvm.StateCreating:     apiclient.SandboxRuntimeStateCreating,
		microvm.StateRestoring:    apiclient.SandboxRuntimeStateCreating,
		microvm.StatePullingImage: apiclient.SandboxRuntimeStateCreating,
		microvm.StateStarted:      apiclient.SandboxRuntimeStateStarted,
		microvm.StateStopped:      apiclient.SandboxRuntimeStateStopped,
		microvm.StatePaused:       apiclient.SandboxRuntimeStatePaused,
		microvm.StateStandby:      apiclient.SandboxRuntimeStatePaused,
		microvm.StateError:        apiclient.SandboxRuntimeStateError,
	}
}

func observedStatus(view sandboxView, observedAt time.Time, limits terminationLimits) (*apiclient.SandboxObservedStatus, bool) {
	sandboxID, err := uuid.Parse(view.sandboxID)
	if err != nil {
		return nil, false
	}
	status := &apiclient.SandboxObservedStatus{SandboxId: sandboxID, ObservedAt: observedAt}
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

func reportWorkload(status *apiclient.SandboxObservedStatus, info microvm.Info, limits terminationLimits) {
	status.ForkDiskGib = int(max(info.ForkDiskGiB, 0))
	switch status.State {
	case apiclient.SandboxRuntimeStateStarted:
		status.WorkloadReadyAt = info.WorkloadReadyAt
	case apiclient.SandboxRuntimeStateStopped:
		if info.Termination != nil {
			status.Termination = limits.toAPI(*info.Termination)
			status.Restarting = info.RestartPolicy.Pending(info.RestartStatus, info.Termination)
		}
	default:
	}
}

func failedOnGuestStorage(record *state.SandboxConvergence) bool {
	return record != nil && record.FailureReason != "" && record.Result != nil &&
		record.Result.ErrorCode == apiclient.JobErrorCodeGuestStorageExhausted
}

func observedState(view sandboxView) (apiclient.SandboxRuntimeState, string, bool) {
	switch {
	case view.runtime == nil && view.converging &&
		view.desired.Lifecycle != apiclient.SandboxLifecycleDestroyed:
		return apiclient.SandboxRuntimeStateCreating, "", true
	case view.record != nil && view.record.FailureReason != "":
		return apiclient.SandboxRuntimeStateError, view.record.FailureReason, true
	case view.runtime != nil:
		return hostedState(view.runtime)
	case view.record == nil:
		return "", "", false
	case destroyedAt(view.desired, view.record):
		return apiclient.SandboxRuntimeStateDestroyed, "", true
	case view.record.Materialized:
		return apiclient.SandboxRuntimeStateMissing, "", true
	default:
		return "", "", false
	}
}

func hostedState(runtime *microvm.Observation) (apiclient.SandboxRuntimeState, string, bool) {
	state, known := runtimeStates()[runtime.Info.State]
	if !known || !runtime.InspectionComplete {
		return "", "", false
	}
	if state != apiclient.SandboxRuntimeStateError {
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

func destroyedAt(desired *apiclient.DesiredSandbox, record *state.SandboxConvergence) bool {
	return desired.Lifecycle == apiclient.SandboxLifecycleDestroyed &&
		record.ObservedSpecGeneration >= desired.SpecGeneration
}

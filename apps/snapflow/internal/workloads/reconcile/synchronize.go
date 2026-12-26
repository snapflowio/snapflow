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
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (manager *Manager) synchronize(ctx context.Context, item work) outcome {
	if item.desired != nil && endsCompute(item.desired) {
		defer manager.releases.end(item.workloadID)
	}
	if item.withheld || manager.local.isHeld(item.workloadID) || !item.authorized(time.Now()) {
		return outcomeSettled
	}
	if item.desired == nil {
		return manager.remove(ctx, item.workloadID)
	}
	if manager.activity.isSuppressed(item.workloadID, item.revision) {
		return outcomeSettled
	}
	held := manager.holds.Held(item.workloadID)
	record, found := manager.records.get(item.workloadID)
	if found && !pending(record, item.desired) && record.PaymentHeld == held {
		return outcomeSettled
	}
	target := Target{Desired: item.desired, PaymentHeld: held}
	if found {
		target.Record = &record
	}
	manager.activity.begin(item.workloadID, target)
	converged, err := manager.converger.Converge(ctx, target)
	manager.activity.end(item.workloadID)
	switch {
	case err == nil:
		return manager.record(ctx, converged)
	case errors.Is(err, errSuperseded), ctx.Err() != nil:
		manager.log.DebugContext(ctx, "Workload convergence did not finish", "workload_id", item.workloadID, "error", err, "cause", context.Cause(ctx))
		return outcomeSettled
	default:
		manager.log.WarnContext(ctx, "Workload convergence will be retried", "workload_id", item.workloadID, "error", err)
		return outcomeRetry
	}
}

func pending(record state.WorkloadConvergence, desired *apiclient.DesiredWorkload) bool {
	switch {
	case record.AssignmentGeneration > desired.AssignmentGeneration:
		return false
	case record.AssignmentGeneration < desired.AssignmentGeneration:
		return true
	default:
		return record.ObservedSpecGeneration < desired.SpecGeneration
	}
}

func (manager *Manager) record(ctx context.Context, converged state.WorkloadConvergence) outcome {
	if err := manager.records.put(ctx, converged); err != nil {
		manager.log.ErrorContext(ctx, "Failed to record workload convergence", "workload_id", converged.WorkloadID, "error", err)
		return outcomeRetry
	}
	logArguments := []any{
		"workload_id", converged.WorkloadID,
		"assignment_generation", converged.AssignmentGeneration,
		"spec_generation", converged.ObservedSpecGeneration,
	}
	if converged.FailureReason != "" {
		manager.log.WarnContext(ctx, "Workload convergence failed", append(logArguments, "reason", converged.FailureReason)...)
	} else {
		manager.log.InfoContext(ctx, "Workload converged", logArguments...)
	}
	manager.reporter.request()
	return outcomeSettled
}

func (manager *Manager) remove(ctx context.Context, workloadID string) outcome {
	if record, found := manager.records.get(workloadID); found {
		manager.meter.Flush(ctx, vmruntime.Assignment{WorkloadID: workloadID, Generation: record.AssignmentGeneration})
	}
	err := manager.runtime.Destroy(ctx, workloadID)
	manager.releases.end(workloadID)
	if err != nil {
		if ctx.Err() == nil {
			manager.log.WarnContext(ctx, "Failed to remove an unlisted workload runtime", "workload_id", workloadID, "error", err)
		}
		return outcomeRetry
	}
	if err := manager.records.remove(ctx, workloadID); err != nil {
		manager.log.ErrorContext(ctx, "Failed to forget an unlisted workload", "workload_id", workloadID, "error", err)
		return outcomeRetry
	}
	manager.activity.forget(workloadID)
	manager.log.InfoContext(ctx, "Removed a workload the desired state no longer lists", "workload_id", workloadID)
	manager.reporter.request()
	return outcomeRemoved
}

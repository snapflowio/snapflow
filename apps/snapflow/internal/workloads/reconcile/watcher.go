// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"encoding/json"
	"fmt"
	"maps"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const desiredStateResyncInterval = control.LongPollWait

func (manager *Manager) watch(ctx context.Context) {
	resync := time.NewTicker(desiredStateResyncInterval)
	defer resync.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-manager.desired.Changed():
			manager.accept(ctx, manager.desired.Latest())
		case <-manager.holds.changed:
		case <-resync.C:
		}
		manager.applyEnvironments(ctx)
		manager.dispatch(ctx)
		manager.removeUnlistedVolumes(ctx, time.Now())
	}
}

func (manager *Manager) accept(ctx context.Context, section *json.RawMessage) {
	parsed, err := manager.parse(*section, time.Now())
	if err != nil {
		manager.log.WarnContext(ctx, "Rejected machine desired state; keeping the last valid document", "error", err)
		return
	}
	manager.current.Store(parsed)
	manager.images.Apply(parsed.Revision, parsed.Images)
	manager.log.DebugContext(ctx, "Accepted machine desired state", "revision", parsed.Revision, "workloads", len(parsed.Workloads), "volumes", len(parsed.Volumes))
	for index := range parsed.WithheldWorkloads {
		withheld := &parsed.WithheldWorkloads[index]
		manager.log.WarnContext(ctx, "Control plane withheld a workload intent; keeping the workload as it is",
			"workload_id", withheld.WorkloadId.String(), "reason", withheld.Reason, "revision", parsed.Revision)
	}
}

func (manager *Manager) parse(raw json.RawMessage, now time.Time) (*apiclient.MachineWorkloadDesiredState, error) {
	parsed, err := workload.DecodeDesiredState(raw)
	if err != nil {
		return nil, err
	}
	if current := manager.current.Load(); current != nil && parsed.Revision < current.Revision {
		return nil, fmt.Errorf("revision %d would roll back revision %d", parsed.Revision, current.Revision)
	}
	if !now.Before(parsed.ExpiresAt) {
		return nil, fmt.Errorf("document expired at %s", parsed.ExpiresAt)
	}
	return parsed, nil
}

func (manager *Manager) dispatch(ctx context.Context) {
	current := manager.current.Load()
	if current == nil {
		return
	}
	revision, expiresAt := current.Revision, current.ExpiresAt
	listed := make(map[string]bool, len(current.Workloads)+len(current.WithheldWorkloads))
	for index := range current.WithheldWorkloads {
		listed[current.WithheldWorkloads[index].WorkloadId.String()] = true
	}
	for index := range current.Workloads {
		listed[current.Workloads[index].WorkloadId.String()] = true
	}
	inventory, err := manager.runtime.Inventory(ctx)
	if err != nil {
		manager.log.WarnContext(ctx, "Failed to inspect runtime inventory for unlisted workloads", "error", err)
		for workloadID := range listed {
			manager.releases.end(workloadID)
		}
	} else {
		unlisted := manager.unlisted(inventory, listed)
		manager.workers.retireIdle(keptWorkloads(listed, unlisted))
		manager.releases.retain(slices.Concat(unlisted, stopping(inventory, current.Workloads)))
		for _, workloadID := range unlisted {
			manager.workers.update(work{workloadID: workloadID, revision: revision, expiresAt: expiresAt})
		}
	}
	for index := range current.WithheldWorkloads {
		workloadID := current.WithheldWorkloads[index].WorkloadId.String()
		manager.workers.update(work{workloadID: workloadID, withheld: true, revision: revision, expiresAt: expiresAt})
	}
	for index := range current.Workloads {
		desired := &current.Workloads[index]
		manager.workers.update(work{workloadID: desired.WorkloadId.String(), desired: desired, revision: revision, expiresAt: expiresAt})
	}
}

func keptWorkloads(listed map[string]bool, unlisted []string) map[string]bool {
	kept := maps.Clone(listed)
	for _, workloadID := range unlisted {
		kept[workloadID] = true
	}
	return kept
}

func (manager *Manager) unlisted(inventory []microvm.Observation, listed map[string]bool) []string {
	candidates := make(map[string]bool, len(inventory))
	for index := range inventory {
		if inventory[index].ControlPlaneManaged {
			candidates[inventory[index].ID] = true
		}
	}
	for workloadID := range manager.records.snapshot() {
		candidates[workloadID] = true
	}
	unlisted := make([]string, 0, len(candidates))
	for workloadID := range candidates {
		if !listed[workloadID] && !manager.local.isHeld(workloadID) {
			unlisted = append(unlisted, workloadID)
		}
	}
	return unlisted
}

func stopping(inventory []microvm.Observation, workloads []apiclient.DesiredWorkload) []string {
	occupied := make(map[string]bool, len(inventory))
	for index := range inventory {
		occupied[inventory[index].ID] = holdsCompute(inventory[index].Info.State)
	}
	var workloadIDs []string
	for index := range workloads {
		workloadID := workloads[index].WorkloadId.String()
		if occupied[workloadID] && endsCompute(&workloads[index]) {
			workloadIDs = append(workloadIDs, workloadID)
		}
	}
	return workloadIDs
}

func endsCompute(desired *apiclient.DesiredWorkload) bool {
	return desired.Lifecycle == apiclient.WorkloadLifecycleStopped || desired.Lifecycle == apiclient.WorkloadLifecycleDestroyed
}

func holdsCompute(current microvm.State) bool {
	switch current {
	case microvm.StateStopped, microvm.StateStandby, microvm.StateError, microvm.StateDestroyed:
		return false
	default:
		return true
	}
}

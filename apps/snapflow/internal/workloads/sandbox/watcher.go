// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"fmt"
	"time"

	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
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
		case <-resync.C:
		}
		manager.dispatch(ctx)
	}
}

func (manager *Manager) accept(ctx context.Context, section *apiclient.MachineSandboxDesiredStateDto) {
	parsed, err := manager.parse(section.Digest, section.Document, time.Now())
	if err != nil {
		manager.log.WarnContext(ctx, "Rejected machine desired state; keeping the last valid document", "error", err)
		return
	}
	manager.current.Store(parsed)
	manager.snapshots.Apply(parsed.GetRevision(), parsed.GetSnapshots())
	manager.log.DebugContext(ctx, "Accepted machine desired state", "revision", parsed.GetRevision(), "sandboxes", len(parsed.GetSandboxes()))
}

func (manager *Manager) parse(digest, encoded string, now time.Time) (*machinev1alpha1.MachineDesiredState, error) {
	parsed := &machinev1alpha1.MachineDesiredState{}
	if err := workload.Decode(encoded, parsed); err != nil {
		return nil, err
	}
	if parsed.GetDigest() != digest {
		return nil, fmt.Errorf("document digest %s was served as %s", parsed.GetDigest(), digest)
	}
	if current := manager.current.Load(); current != nil && parsed.GetRevision() < current.GetRevision() {
		return nil, fmt.Errorf("revision %d would roll back revision %d", parsed.GetRevision(), current.GetRevision())
	}
	if !now.Before(parsed.GetExpiresAt().AsTime()) {
		return nil, fmt.Errorf("document expired at %s", parsed.GetExpiresAt().AsTime())
	}
	return parsed, nil
}

func (manager *Manager) dispatch(ctx context.Context) {
	current := manager.current.Load()
	if current == nil {
		return
	}
	revision, expiresAt := current.GetRevision(), current.GetExpiresAt().AsTime()
	listed := make(map[string]bool, len(current.GetSandboxes()))
	for _, desired := range current.GetSandboxes() {
		listed[desired.GetSandboxId()] = true
		manager.workers.update(work{sandboxID: desired.GetSandboxId(), desired: desired, revision: revision, expiresAt: expiresAt})
	}
	unlisted, err := manager.unlisted(ctx, listed)
	if err != nil {
		manager.log.WarnContext(ctx, "Failed to inspect runtime inventory for unlisted sandboxes", "error", err)
		return
	}
	for _, sandboxID := range unlisted {
		manager.workers.update(work{sandboxID: sandboxID, revision: revision, expiresAt: expiresAt})
	}
}

func (manager *Manager) unlisted(ctx context.Context, listed map[string]bool) ([]string, error) {
	inventory, err := manager.runtime.RuntimeInventory(ctx)
	if err != nil {
		return nil, err
	}
	candidates := make(map[string]bool, len(inventory))
	for index := range inventory {
		if inventory[index].ControlPlaneManaged {
			candidates[inventory[index].ID] = true
		}
	}
	for sandboxID := range manager.records.snapshot() {
		candidates[sandboxID] = true
	}
	unlisted := make([]string, 0, len(candidates))
	for sandboxID := range candidates {
		if !listed[sandboxID] && !manager.local.isHeld(sandboxID) {
			unlisted = append(unlisted, sandboxID)
		}
	}
	return unlisted, nil
}

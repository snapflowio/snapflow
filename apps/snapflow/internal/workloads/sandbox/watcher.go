// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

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
		case <-resync.C:
		}
		manager.dispatch(ctx)
	}
}

func (manager *Manager) accept(ctx context.Context, section *json.RawMessage) {
	parsed, err := manager.parse(*section, time.Now())
	if err != nil {
		manager.log.WarnContext(ctx, "Rejected machine desired state; keeping the last valid document", "error", err)
		return
	}
	manager.current.Store(parsed)
	manager.snapshots.Apply(parsed.Revision, parsed.Snapshots)
	manager.log.DebugContext(ctx, "Accepted machine desired state", "revision", parsed.Revision, "sandboxes", len(parsed.Sandboxes))
	for index := range parsed.WithheldSandboxes {
		withheld := &parsed.WithheldSandboxes[index]
		manager.log.WarnContext(ctx, "Control plane withheld a sandbox intent; keeping the sandbox as it is",
			"sandbox", withheld.SandboxId.String(), "reason", withheld.Reason, "revision", parsed.Revision)
	}
}

func (manager *Manager) parse(raw json.RawMessage, now time.Time) (*apiclient.MachineSandboxDesiredState, error) {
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
	listed := make(map[string]bool, len(current.Sandboxes)+len(current.WithheldSandboxes))
	for index := range current.WithheldSandboxes {
		listed[current.WithheldSandboxes[index].SandboxId.String()] = true
	}
	for index := range current.Sandboxes {
		listed[current.Sandboxes[index].SandboxId.String()] = true
	}
	unlisted, err := manager.unlisted(ctx, listed)
	if err != nil {
		manager.log.WarnContext(ctx, "Failed to inspect runtime inventory for unlisted sandboxes", "error", err)
		for sandboxID := range listed {
			manager.releases.end(sandboxID)
		}
	} else {
		manager.releases.retain(unlisted)
		for _, sandboxID := range unlisted {
			manager.workers.update(work{sandboxID: sandboxID, revision: revision, expiresAt: expiresAt})
		}
	}
	for index := range current.WithheldSandboxes {
		sandboxID := current.WithheldSandboxes[index].SandboxId.String()
		manager.workers.update(work{sandboxID: sandboxID, withheld: true, revision: revision, expiresAt: expiresAt})
	}
	for index := range current.Sandboxes {
		desired := &current.Sandboxes[index]
		manager.workers.update(work{sandboxID: desired.SandboxId.String(), desired: desired, revision: revision, expiresAt: expiresAt})
	}
}

func (manager *Manager) unlisted(ctx context.Context, listed map[string]bool) ([]string, error) {
	inventory, err := manager.runtime.Inventory(ctx)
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

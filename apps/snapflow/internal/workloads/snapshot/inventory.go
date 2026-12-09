// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package snapshot

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	inventorySchema            = "MachineSnapshotInventory"
	inventorySnapshotsProperty = "snapshots"
	reportEnvelopeAllowance    = 256
	snapshotSeparatorAllowance = 2
)

func (store *Store) reportLogged(ctx context.Context) {
	if err := store.reportInventory(ctx); err != nil && ctx.Err() == nil {
		store.log.WarnContext(ctx, "Failed to report the snapshot inventory", "error", err)
	}
}

func (store *Store) reportInventory(ctx context.Context) error {
	inventory, ready, err := store.Inventory()
	if err != nil || !ready {
		return err
	}
	return reportInventory(ctx, store.client, inventory)
}

func (store *Store) Inventory() (*apiclient.MachineSnapshotInventory, bool, error) {
	store.mu.Lock()
	defer store.mu.Unlock()
	if !store.applied {
		return nil, false, nil
	}
	snapshots := make([]apiclient.ObservedSnapshot, 0, len(store.entries))
	for ref, current := range store.entries {
		snapshots = append(snapshots, observedSnapshot(ref, current))
	}
	slices.SortFunc(snapshots, store.reportOrderLocked)
	bounded, err := withinReportLimits(snapshots, store.reportedLimit)
	if err != nil {
		return nil, false, err
	}
	return &apiclient.MachineSnapshotInventory{DesiredStateRevision: store.revision, Snapshots: bounded}, true, nil
}

func (store *Store) reportOrderLocked(left, right apiclient.ObservedSnapshot) int {
	leftDesired, rightDesired := store.desired[left.Ref] != nil, store.desired[right.Ref] != nil
	switch {
	case leftDesired && !rightDesired:
		return -1
	case rightDesired && !leftDesired:
		return 1
	default:
		return strings.Compare(left.Ref, right.Ref)
	}
}

func withinReportLimits(snapshots []apiclient.ObservedSnapshot, limit int) ([]apiclient.ObservedSnapshot, error) {
	size := reportEnvelopeAllowance
	for index, snapshot := range snapshots {
		encoded, err := json.Marshal(snapshot)
		if err != nil {
			return nil, fmt.Errorf("encode snapshot %s inventory: %w", snapshot.Ref, err)
		}
		size += len(encoded) + snapshotSeparatorAllowance
		if index == limit || size > control.ReportBodyBudget {
			return snapshots[:index], nil
		}
	}
	return snapshots, nil
}

func observedSnapshot(ref string, current *entry) apiclient.ObservedSnapshot {
	observed := apiclient.ObservedSnapshot{Ref: ref, State: current.state}
	if current.errorReason != "" {
		observed.ErrorReason = new(current.errorReason)
	}
	if !current.present() {
		return observed
	}
	observed.Digest = new(current.record.Digest)
	observed.SizeBytes = current.record.SizeBytes
	if template := current.record.Template; templateKey(template) != "" {
		prepared := *template
		prepared.Capabilities = slices.Clone(template.Capabilities)
		observed.Template = &prepared
	}
	return observed
}

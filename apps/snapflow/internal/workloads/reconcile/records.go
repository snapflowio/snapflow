// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"context"
	"maps"
	"sync"

	"github.com/snapflowio/snapflow/internal/foundation/state"
)

type RecordStore interface {
	LoadWorkloadConvergences(context.Context) ([]state.WorkloadConvergence, error)
	SaveWorkloadConvergence(context.Context, state.WorkloadConvergence) error
	DeleteWorkloadConvergence(context.Context, string) error
}

type records struct {
	store RecordStore
	mu    sync.RWMutex
	byID  map[string]state.WorkloadConvergence
}

func newRecords(store RecordStore) *records {
	return &records{store: store, byID: make(map[string]state.WorkloadConvergence)}
}

func (records *records) load(ctx context.Context) error {
	loaded, err := records.store.LoadWorkloadConvergences(ctx)
	if err != nil {
		return err
	}
	records.mu.Lock()
	defer records.mu.Unlock()
	for _, record := range loaded {
		records.byID[record.WorkloadID] = record
	}
	return nil
}

func (records *records) get(workloadID string) (state.WorkloadConvergence, bool) {
	records.mu.RLock()
	defer records.mu.RUnlock()
	record, found := records.byID[workloadID]
	return record, found
}

func (records *records) put(ctx context.Context, record state.WorkloadConvergence) error {
	if err := records.store.SaveWorkloadConvergence(ctx, record); err != nil {
		return err
	}
	records.mu.Lock()
	defer records.mu.Unlock()
	records.byID[record.WorkloadID] = record
	return nil
}

func (records *records) remove(ctx context.Context, workloadID string) error {
	if err := records.store.DeleteWorkloadConvergence(ctx, workloadID); err != nil {
		return err
	}
	records.mu.Lock()
	defer records.mu.Unlock()
	delete(records.byID, workloadID)
	return nil
}

func (records *records) snapshot() map[string]state.WorkloadConvergence {
	records.mu.RLock()
	defer records.mu.RUnlock()
	return maps.Clone(records.byID)
}

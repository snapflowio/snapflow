// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package snapshot

import (
	"slices"
	"sync"
	"time"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

type entry struct {
	state              apiclient.SnapshotMachineState
	record             state.SnapshotRecord
	errorReason        string
	backoff            reconnect.Backoff
	retryAt            time.Time
	templateVerifiedAt time.Time
}

func presentEntry(record state.SnapshotRecord) *entry {
	return &entry{
		state:   apiclient.SnapshotMachineStatePresent,
		record:  record,
		backoff: defaultPullBackoff(),
	}
}

func (current *entry) present() bool {
	return current != nil && current.state == apiclient.SnapshotMachineStatePresent
}

type taskKind int

const (
	taskPull taskKind = iota
	taskTemplate
	taskRemoval
)

type task struct {
	kind        taskKind
	done        chan struct{}
	err         error
	promote     chan struct{}
	promoteOnce sync.Once
}

func newTask(kind taskKind) *task {
	return &task{kind: kind, done: make(chan struct{}), promote: make(chan struct{})}
}

func (t *task) promoteNow() {
	t.promoteOnce.Do(func() { close(t.promote) })
}

func templateMatches(prepared *apiclient.PreparedTemplate, preparation *apiclient.TemplatePreparation) bool {
	return prepared != nil &&
		prepared.CpuQuota == preparation.CpuQuota &&
		prepared.MemoryQuota == preparation.MemoryQuota &&
		prepared.StorageQuota == preparation.StorageQuota &&
		slices.Equal(prepared.Capabilities, preparation.Capabilities)
}

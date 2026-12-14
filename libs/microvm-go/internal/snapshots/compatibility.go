// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package snapshots

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

var errWriterMismatch = errors.New("the snapshot was written by a different Cloud Hypervisor release than this runtime runs")

type RestoreKind string

const (
	RestoreKindTemplate RestoreKind = "template"
	RestoreKindFork     RestoreKind = "fork"
	RestoreKindStandby  RestoreKind = "standby"
)

func RestoreKindOf(metadata instancestore.Record) RestoreKind {
	switch {
	case metadata.TemplateKey != "" && !metadata.WorkloadInitialized:
		return RestoreKindTemplate
	case metadata.ForkSourceInstanceID != "" && metadata.StartedAt == nil:
		return RestoreKindFork
	default:
		return RestoreKindStandby
	}
}

type StandbyRetiredError struct {
	cause error
}

func (e *StandbyRetiredError) Error() string {
	return fmt.Sprintf("standby snapshot discarded for a cold boot: %v", e.cause)
}

func (e *StandbyRetiredError) Unwrap() error { return e.cause }

func (m *Manager) writerMismatch(metadata instancestore.Record) error {
	if metadata.SnapshotVMMVersion == m.vmmVersion {
		return nil
	}
	return fmt.Errorf("%w: written by %q, running %q", errWriterMismatch, metadata.SnapshotVMMVersion, m.vmmVersion)
}

func (m *Manager) GateWriter(ctx context.Context, metadata *instancestore.Record, kind RestoreKind) error {
	mismatch := m.writerMismatch(*metadata)
	if mismatch == nil {
		return nil
	}
	if kind == RestoreKindStandby {
		return m.retireStandby(ctx, metadata, mismatch)
	}
	return RestoreFailure(microvm.CodeRestoreSnapshotIncompatible, mismatch)
}

func (m *Manager) retireStandby(ctx context.Context, metadata *instancestore.Record, cause error) error {
	m.logger.WarnContext(
		ctx,
		"discarding a standby snapshot written by another Cloud Hypervisor release; the instance cold boots from its persisted disk",
		"instance_id", metadata.ID,
		"snapshot_vmm_version", metadata.SnapshotVMMVersion,
		"vmm_version", m.vmmVersion,
	)
	if err := m.Forget(metadata); err != nil {
		return errors.Join(cause, fmt.Errorf("discard the unrestorable standby snapshot: %w", err))
	}
	now := time.Now().UTC()
	metadata.PID = 0
	metadata.StoppedAt = &now
	metadata.WorkloadReadyAt = nil
	metadata.Termination = microvm.CrashedTermination(microvm.UnplannedStopSnapshotIncompatible.String(), now)
	if err := m.persist.PersistState(metadata, microvm.StateStopped); err != nil {
		return errors.Join(cause, fmt.Errorf("persist the instance without its unrestorable snapshot: %w", err))
	}
	return &StandbyRetiredError{cause: cause}
}

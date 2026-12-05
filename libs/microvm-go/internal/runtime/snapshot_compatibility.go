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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/types"
)

var errSnapshotWriterMismatch = errors.New("the snapshot was written by a different Cloud Hypervisor release than this runtime runs")

type restoreKind string

const (
	restoreKindTemplate restoreKind = "template"
	restoreKindFork     restoreKind = "fork"
	restoreKindStandby  restoreKind = "standby"
)

func instanceRestoreKind(metadata state.InstanceMetadata) restoreKind {
	switch {
	case metadata.TemplateKey != "" && !metadata.WorkloadInitialized:
		return restoreKindTemplate
	case metadata.ForkSourceInstanceID != "" && metadata.StartedAt == nil:
		return restoreKindFork
	default:
		return restoreKindStandby
	}
}

type standbySnapshotRetiredError struct {
	cause error
}

func (e *standbySnapshotRetiredError) Error() string {
	return fmt.Sprintf("standby snapshot discarded for a cold boot: %v", e.cause)
}

func (e *standbySnapshotRetiredError) Unwrap() error { return e.cause }

func (b *Backend) snapshotWriterMismatch(metadata state.InstanceMetadata) error {
	current := b.vmmBinaries.Version()
	if metadata.SnapshotVMMVersion == current {
		return nil
	}
	return fmt.Errorf("%w: written by %q, running %q", errSnapshotWriterMismatch, metadata.SnapshotVMMVersion, current)
}

func (b *Backend) gateSnapshotWriter(ctx context.Context, metadata *state.InstanceMetadata, kind restoreKind) error {
	mismatch := b.snapshotWriterMismatch(*metadata)
	if mismatch == nil {
		return nil
	}
	switch kind {
	case restoreKindStandby:
		return b.retireStandbySnapshot(ctx, metadata, mismatch)
	case restoreKindTemplate:
		return templateUnavailable(newRestoreFailure(restoreFailureSnapshotIncompatible, mismatch))
	default:
		return newRestoreFailure(restoreFailureSnapshotIncompatible, mismatch)
	}
}

func (b *Backend) retireStandbySnapshot(ctx context.Context, metadata *state.InstanceMetadata, cause error) error {
	slog.WarnContext(
		ctx,
		"discarding a standby snapshot written by another Cloud Hypervisor release; the instance cold boots from its persisted disk",
		"instance_id", metadata.ID,
		"snapshot_vmm_version", metadata.SnapshotVMMVersion,
		"vmm_version", b.vmmBinaries.Version(),
	)
	if err := b.forgetInstanceSnapshot(metadata); err != nil {
		return errors.Join(cause, fmt.Errorf("discard the unrestorable standby snapshot: %w", err))
	}
	now := time.Now().UTC()
	metadata.PID = 0
	metadata.StoppedAt = &now
	metadata.ExitCode = nil
	metadata.ExitMessage = types.UnplannedStopSnapshotIncompatible.String()
	if err := b.persistRuntimeState(metadata, types.RuntimeStateStopped); err != nil {
		return errors.Join(cause, fmt.Errorf("persist the instance without its unrestorable snapshot: %w", err))
	}
	return &standbySnapshotRetiredError{cause: cause}
}

func (b *Backend) restoreOrColdBootLocked(ctx context.Context, instanceID string, options types.StartOptions) error {
	err := b.restoreLocked(ctx, instanceID, options)
	var retired *standbySnapshotRetiredError
	if !errors.As(err, &retired) {
		return err
	}
	return b.startLocked(ctx, instanceID, options)
}

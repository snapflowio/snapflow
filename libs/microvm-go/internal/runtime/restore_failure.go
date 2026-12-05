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
	"net/http"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
)

type restoreFailureKind string

const (
	restoreFailureSnapshotIncompatible     restoreFailureKind = "snapshot_incompatible"
	restoreFailureExternalResourceBusy     restoreFailureKind = "external_resource_busy"
	restoreFailureProcessCleanupIncomplete restoreFailureKind = "process_cleanup_incomplete"
	restoreFailureLaunch                   restoreFailureKind = "launch"
	restoreFailureVMMExited                restoreFailureKind = "vmm_exited"
	restoreFailureGuestReadiness           restoreFailureKind = "guest_readiness"
)

func restoreFailureCodes() map[restoreFailureKind]string {
	return map[restoreFailureKind]string{
		restoreFailureSnapshotIncompatible:     "MICROVM_RESTORE_SNAPSHOT_INCOMPATIBLE",
		restoreFailureExternalResourceBusy:     "MICROVM_RESTORE_EXTERNAL_RESOURCE_BUSY",
		restoreFailureProcessCleanupIncomplete: "MICROVM_RESTORE_PROCESS_CLEANUP_INCOMPLETE",
		restoreFailureLaunch:                   "MICROVM_RESTORE_FAILED",
		restoreFailureVMMExited:                "MICROVM_RESTORE_VMM_EXITED",
		restoreFailureGuestReadiness:           "MICROVM_RESTORE_GUEST_NOT_READY",
	}
}

type restoreFailure struct {
	kind  restoreFailureKind
	cause error
}

func (e *restoreFailure) Error() string {
	return fmt.Sprintf("microVM restore %s: %v", e.kind, e.cause)
}

func (e *restoreFailure) Unwrap() error { return e.cause }

func (e *restoreFailure) ErrorCode() string { return restoreFailureCodes()[e.kind] }

func (e *restoreFailure) HTTPStatusCode() int {
	switch e.kind {
	case restoreFailureGuestReadiness:
		return http.StatusFailedDependency
	case restoreFailureSnapshotIncompatible, restoreFailureExternalResourceBusy:
		return http.StatusConflict
	default:
		return http.StatusInternalServerError
	}
}

func newRestoreFailure(kind restoreFailureKind, cause error) error {
	if cause == nil {
		return nil
	}
	var existing *restoreFailure
	if errors.As(cause, &existing) {
		return cause
	}
	return &restoreFailure{kind: kind, cause: cause}
}

func classifyPostResumeRestoreFailure(ctx context.Context, spec cloudhypervisor.Config, process cloudhypervisor.Process, cause error) error {
	if process.Running() {
		return newRestoreFailure(restoreFailureGuestReadiness, cause)
	}
	diagnostic := cloudhypervisor.WithLogTail(cause, spec.VMMLogPath)
	slog.ErrorContext(ctx, "the VMM exited after it resumed a restored snapshot",
		"instance_id", spec.ID,
		"exit", process.ExitDescription(),
		"error", diagnostic,
	)
	return newRestoreFailure(restoreFailureVMMExited, diagnostic)
}

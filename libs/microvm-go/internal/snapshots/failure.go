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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
)

const (
	OperationRestore        = "restore"
	operationSnapshotMemory = "snapshot memory"
	OperationStandby        = "standby"
)

func RestoreFailure(code microvm.Code, cause error) error {
	if cause == nil {
		return nil
	}
	if microvm.HasCode(
		cause,
		microvm.CodeRestoreSnapshotIncompatible,
		microvm.CodeRestoreResourceBusy,
		microvm.CodeRestoreCleanupIncomplete,
		microvm.CodeRestoreFailed,
		microvm.CodeRestoreVMMExited,
		microvm.CodeRestoreGuestNotReady,
	) {
		return cause
	}
	return &microvm.Error{Code: code, Op: OperationRestore, Err: cause}
}

func (m *Manager) ResumeFailure(ctx context.Context, spec cloudhypervisor.Config, process cloudhypervisor.Process, cause error) error {
	if process.Running() {
		return RestoreFailure(microvm.CodeRestoreGuestNotReady, cause)
	}
	diagnostic := cloudhypervisor.WithLogTail(cause, spec.VMMLogPath)
	m.logger.ErrorContext(ctx, "the VMM exited after it resumed a restored snapshot",
		"instance_id", spec.ID,
		"exit", process.ExitDescription(),
		"error", diagnostic,
	)
	return RestoreFailure(microvm.CodeRestoreVMMExited, diagnostic)
}

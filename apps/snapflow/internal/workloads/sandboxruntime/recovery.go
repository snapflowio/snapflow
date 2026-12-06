// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (runtime *Runtime) Recover(
	ctx context.Context,
	assignment Assignment,
	recovery *apiclient.SandboxRecovery,
	spec *apiclient.SandboxSpec,
) error {
	errorReason, backupErrorReason := workload.Optional(recovery.ErrorReason), workload.Optional(recovery.BackupErrorReason)
	if !workload.IsRecoverable(errorReason) && !workload.IsRecoverable(backupErrorReason) {
		return fmt.Errorf(
			"unable to deduce recovery type from error reason %q or backup error reason %q",
			errorReason,
			backupErrorReason,
		)
	}
	info, err := runtime.engine.Instances().Info(ctx, assignment.SandboxID)
	if err != nil {
		return fmt.Errorf("inspect sandbox before recovery: %w", err)
	}
	targetStorage, err := recoveredStorage(info.StorageGiB, int64(spec.Resources.StorageQuota))
	if err != nil {
		return err
	}
	if info.State != microvm.StateStopped {
		if err := runtime.Stop(ctx, assignment, true); err != nil {
			return fmt.Errorf("stop sandbox for storage recovery: %w", err)
		}
	}
	if err := runtime.engine.Instances().Resize(ctx, assignment.SandboxID, microvm.ResizeRequest{
		Storage:              &targetStorage,
		AssignmentGeneration: int(assignment.Generation),
	}); err != nil {
		return fmt.Errorf("expand sandbox storage for recovery: %w", err)
	}
	if err := runtime.engine.Instances().UpdateNetwork(ctx, assignment.SandboxID, toMicroVMNetworkSettings(spec.Network)); err != nil {
		return fmt.Errorf("reapply sandbox network policy for recovery: %w", err)
	}
	return nil
}

func recoveredStorage(currentStorage, storageQuota int64) (int64, error) {
	if currentStorage <= 0 {
		currentStorage = storageQuota
	}
	targetStorage := currentStorage + percentageCeiling(storageQuota, storageRecoveryIncrement)
	if targetStorage > storageQuota+percentageCeiling(storageQuota, storageRecoveryMaximum) {
		return 0, errors.New("storage cannot be further expanded")
	}
	return targetStorage, nil
}

func percentageCeiling(value, percentage int64) int64 {
	return (value*percentage + percentageBase - 1) / percentageBase
}

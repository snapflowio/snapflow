// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (runtime *Runtime) Recover(
	ctx context.Context,
	assignment Assignment,
	spec *apiclient.WorkloadSpec,
) error {
	info, err := runtime.engine.Instances().Info(ctx, assignment.WorkloadID)
	if err != nil {
		return fmt.Errorf("inspect workload before recovery: %w", err)
	}
	targetStorage := recoveredStorage(info.StorageGiB, int64(spec.Resources.StorageQuota))
	if info.State != microvm.StateStopped {
		if err := runtime.Stop(ctx, assignment, ForcedStop()); err != nil {
			return fmt.Errorf("stop workload for storage recovery: %w", err)
		}
	}
	if err := runtime.engine.Instances().Resize(ctx, assignment.WorkloadID, microvm.ResizeRequest{
		Storage:              &targetStorage,
		AssignmentGeneration: int(assignment.Generation),
	}); err != nil {
		return fmt.Errorf("expand workload storage for recovery: %w", err)
	}
	if err := runtime.engine.Instances().UpdateNetwork(ctx, assignment.WorkloadID, toMicroVMNetworkSettings(spec.Network)); err != nil {
		return fmt.Errorf("reapply workload network policy for recovery: %w", err)
	}
	return nil
}

func recoveredStorage(currentStorage, storageQuota int64) int64 {
	if currentStorage <= 0 {
		currentStorage = storageQuota
	}
	expanded := currentStorage + percentageCeiling(storageQuota, storageRecoveryIncrement)
	limit := storageQuota + percentageCeiling(storageQuota, storageRecoveryMaximum)
	return max(currentStorage, min(expanded, limit))
}

func percentageCeiling(value, percentage int64) int64 {
	return (value*percentage + percentageBase - 1) / percentageBase
}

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
	"math"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (runtime *Runtime) FreeDiskSpace(ctx context.Context) (*apiclient.FreeDiskSpaceResult, error) {
	cleanup, err := runtime.engine.Disk().FreeSpace(ctx)
	if err != nil {
		return nil, fmt.Errorf("free machine disk space: %w", err)
	}
	result := &apiclient.FreeDiskSpaceResult{
		Reclaimed:            make([]apiclient.ReclaimedDisk, 0, len(cleanup.Reclaimed)),
		ReclaimedBytes:       cleanup.ReclaimedBytes,
		FilesystemBytes:      clampedBytes(cleanup.FilesystemBytes),
		AvailableBytesBefore: clampedBytes(cleanup.AvailableBytesBefore),
		AvailableBytesAfter:  clampedBytes(cleanup.AvailableBytesAfter),
	}
	for _, item := range cleanup.Reclaimed {
		result.Reclaimed = append(result.Reclaimed, apiclient.ReclaimedDisk{
			Kind: reclaimedDiskKind(item.Kind), Item: item.Item, Bytes: item.Bytes,
		})
	}
	return result, nil
}

func reclaimedDiskKind(kind microvm.ReclaimedDiskKind) apiclient.ReclaimedDiskKind {
	switch kind {
	case microvm.ReclaimedBuildCache:
		return apiclient.ReclaimedDiskKindBuildCache
	case microvm.ReclaimedTemplate:
		return apiclient.ReclaimedDiskKindTemplate
	default:
		return apiclient.ReclaimedDiskKindImage
	}
}

func clampedBytes(bytes uint64) int64 {
	return int64(min(bytes, math.MaxInt64))
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (e *Executor) freeDiskSpace(ctx context.Context, _ assignedJob) (*apiclient.JobResult, error) {
	result, err := e.runtime.FreeDiskSpace(ctx)
	if err != nil {
		return nil, err
	}
	e.log.InfoContext(ctx, "Freed machine disk space on request",
		"items", len(result.Reclaimed), "reclaimed_bytes", result.ReclaimedBytes,
		"available_bytes_before", result.AvailableBytesBefore, "available_bytes_after", result.AvailableBytesAfter)
	return &apiclient.JobResult{FreeDiskSpace: result}, nil
}

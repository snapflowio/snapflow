// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"

	"github.com/snapflowio/microvm-go"
)

func (runtime *Runtime) PodStats(ctx context.Context, id string) (microvm.PodStats, error) {
	return runtime.engine.Instances().PodStats(ctx, id)
}

func (runtime *Runtime) RestartContainer(ctx context.Context, assignment Assignment, container string) error {
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return err
	}
	return runtime.engine.Instances().RestartContainer(ctx, assignment.WorkloadID, container)
}

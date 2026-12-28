// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"errors"
	"fmt"
	"sync"

	"github.com/snapflowio/microvm-go"
)

func (runtime *Runtime) StopRunning(ctx context.Context) (int, error) {
	observations, err := runtime.engine.Instances().List(ctx)
	if err != nil {
		return 0, fmt.Errorf("list workloads to stop: %w", err)
	}
	var group sync.WaitGroup
	failures := make([]error, len(observations))
	stopped := 0
	for index := range observations {
		observation := &observations[index]
		if !observation.ControlPlaneManaged || !running(observation.Info.State) {
			continue
		}
		stopped++
		assignment := Assignment{WorkloadID: observation.ID, Generation: observation.Identity.AssignmentGeneration}
		group.Go(func() {
			if err := runtime.Stop(ctx, assignment, StopRequest{ServiceStop: true}); err != nil {
				failures[index] = fmt.Errorf("stop workload %s: %w", assignment.WorkloadID, err)
			}
		})
	}
	group.Wait()
	return stopped, errors.Join(failures...)
}

func running(state microvm.State) bool {
	return state == microvm.StateStarted || state == microvm.StatePaused
}

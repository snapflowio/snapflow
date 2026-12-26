// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"context"
	"fmt"
	"sync"

	"golang.org/x/sync/semaphore"
)

const (
	concurrentCommands         = 32
	concurrentWorkloadCommands = 4
)

type commandSlots struct {
	machine   *semaphore.Weighted
	mu        sync.Mutex
	workloads map[string]*workloadSlots
}

type workloadSlots struct {
	commands *semaphore.Weighted
	holders  int
}

func newCommandSlots() *commandSlots {
	return &commandSlots{machine: semaphore.NewWeighted(concurrentCommands), workloads: make(map[string]*workloadSlots)}
}

func (s *commandSlots) acquire(ctx context.Context, workloadID string) (func(), error) {
	workload := s.enter(workloadID)
	if err := workload.commands.Acquire(ctx, 1); err != nil {
		s.leave(workloadID, workload)
		return nil, fmt.Errorf("wait for a command slot of the workload: %w", err)
	}
	if err := s.machine.Acquire(ctx, 1); err != nil {
		workload.commands.Release(1)
		s.leave(workloadID, workload)
		return nil, fmt.Errorf("wait for a command slot of the machine: %w", err)
	}
	return func() {
		s.machine.Release(1)
		workload.commands.Release(1)
		s.leave(workloadID, workload)
	}, nil
}

func (s *commandSlots) enter(workloadID string) *workloadSlots {
	s.mu.Lock()
	defer s.mu.Unlock()
	workload, found := s.workloads[workloadID]
	if !found {
		workload = &workloadSlots{commands: semaphore.NewWeighted(concurrentWorkloadCommands)}
		s.workloads[workloadID] = workload
	}
	workload.holders++
	return workload
}

func (s *commandSlots) leave(workloadID string, workload *workloadSlots) {
	s.mu.Lock()
	defer s.mu.Unlock()
	workload.holders--
	if workload.holders == 0 {
		delete(s.workloads, workloadID)
	}
}

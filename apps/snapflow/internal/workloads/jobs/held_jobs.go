// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package jobs

import (
	"maps"
	"slices"
	"sync"
)

type heldJobs struct {
	mu       sync.Mutex
	attempts map[string]int32
}

func (held *heldJobs) hold(jobID string, attempt int32) {
	held.mu.Lock()
	defer held.mu.Unlock()
	if held.attempts == nil {
		held.attempts = make(map[string]int32)
	}
	held.attempts[jobID] = max(held.attempts[jobID], attempt)
}

func (held *heldJobs) settle(jobID string, attempt int32) {
	held.mu.Lock()
	defer held.mu.Unlock()
	if held.attempts[jobID] == attempt {
		delete(held.attempts, jobID)
	}
}

func (held *heldJobs) ids() []string {
	held.mu.Lock()
	defer held.mu.Unlock()
	return slices.Collect(maps.Keys(held.attempts))
}

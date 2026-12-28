// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import (
	"maps"
	"sync"
)

type inFlight struct {
	paymentHeld bool
}

type activity struct {
	mu         sync.Mutex
	converging map[string]inFlight
	suppressed map[string]int64
}

func newActivity() *activity {
	return &activity{converging: make(map[string]inFlight), suppressed: make(map[string]int64)}
}

func (activity *activity) begin(workloadID string, target Target) {
	activity.mu.Lock()
	defer activity.mu.Unlock()
	activity.converging[workloadID] = inFlight{paymentHeld: target.PaymentHeld}
}

func (activity *activity) end(workloadID string) {
	activity.mu.Lock()
	defer activity.mu.Unlock()
	delete(activity.converging, workloadID)
}

func (activity *activity) convergingSnapshot() map[string]inFlight {
	activity.mu.Lock()
	defer activity.mu.Unlock()
	return maps.Clone(activity.converging)
}

func (activity *activity) suppress(workloadID string, revision int64) {
	activity.mu.Lock()
	defer activity.mu.Unlock()
	activity.suppressed[workloadID] = revision
}

func (activity *activity) forget(workloadID string) {
	activity.mu.Lock()
	defer activity.mu.Unlock()
	delete(activity.suppressed, workloadID)
}

func (activity *activity) isSuppressed(workloadID string, revision int64) bool {
	activity.mu.Lock()
	defer activity.mu.Unlock()
	suppressedAt, found := activity.suppressed[workloadID]
	if found && revision > suppressedAt {
		delete(activity.suppressed, workloadID)
		return false
	}
	return found
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import "sync"

type PaymentHolds struct {
	mu      sync.Mutex
	held    map[string]bool
	changed chan struct{}
}

func NewPaymentHolds() *PaymentHolds {
	return &PaymentHolds{held: make(map[string]bool), changed: make(chan struct{}, 1)}
}

func (holds *PaymentHolds) Set(workloadID string, held bool) {
	holds.mu.Lock()
	defer holds.mu.Unlock()
	if holds.held[workloadID] == held {
		return
	}
	if held {
		holds.held[workloadID] = true
	} else {
		delete(holds.held, workloadID)
	}
	select {
	case holds.changed <- struct{}{}:
	default:
	}
}

func (holds *PaymentHolds) Held(workloadID string) bool {
	holds.mu.Lock()
	defer holds.mu.Unlock()
	return holds.held[workloadID]
}

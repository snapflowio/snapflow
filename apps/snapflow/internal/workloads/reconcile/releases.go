// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package reconcile

import "sync"

type releases struct {
	mu      sync.Mutex
	mark    func(string) func()
	unmarks map[string]func()
}

func newReleases(mark func(string) func()) *releases {
	return &releases{mark: mark, unmarks: make(map[string]func())}
}

func (r *releases) retain(workloadIDs []string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	retained := make(map[string]struct{}, len(workloadIDs))
	for _, workloadID := range workloadIDs {
		retained[workloadID] = struct{}{}
		if _, marked := r.unmarks[workloadID]; !marked {
			r.unmarks[workloadID] = r.mark(workloadID)
		}
	}
	for workloadID, unmark := range r.unmarks {
		if _, kept := retained[workloadID]; !kept {
			delete(r.unmarks, workloadID)
			unmark()
		}
	}
}

func (r *releases) end(workloadID string) {
	r.mu.Lock()
	unmark, marked := r.unmarks[workloadID]
	delete(r.unmarks, workloadID)
	r.mu.Unlock()
	if marked {
		unmark()
	}
}

func (r *releases) endAll() {
	r.retain(nil)
}

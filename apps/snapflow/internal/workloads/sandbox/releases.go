// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import "sync"

type releases struct {
	mu      sync.Mutex
	mark    func(string) func()
	unmarks map[string]func()
}

func newReleases(mark func(string) func()) *releases {
	return &releases{mark: mark, unmarks: make(map[string]func())}
}

func (r *releases) retain(sandboxIDs []string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	retained := make(map[string]struct{}, len(sandboxIDs))
	for _, sandboxID := range sandboxIDs {
		retained[sandboxID] = struct{}{}
		if _, marked := r.unmarks[sandboxID]; !marked {
			r.unmarks[sandboxID] = r.mark(sandboxID)
		}
	}
	for sandboxID, unmark := range r.unmarks {
		if _, kept := retained[sandboxID]; !kept {
			delete(r.unmarks, sandboxID)
			unmark()
		}
	}
}

func (r *releases) end(sandboxID string) {
	r.mu.Lock()
	unmark, marked := r.unmarks[sandboxID]
	delete(r.unmarks, sandboxID)
	r.mu.Unlock()
	if marked {
		unmark()
	}
}

func (r *releases) endAll() {
	r.retain(nil)
}

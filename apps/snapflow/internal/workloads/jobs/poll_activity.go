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
)

type pollActivity struct {
	mu      sync.Mutex
	busy    int
	drains  int
	changed chan struct{}
}

func (a *pollActivity) begin() { a.update(func() { a.busy++ }) }

func (a *pollActivity) end() { a.update(func() { a.busy-- }) }

func (a *pollActivity) beginPoll(ctx context.Context) bool {
	return a.await(ctx, func() bool {
		if a.drains > 0 {
			return false
		}
		a.busy++
		return true
	})
}

func (a *pollActivity) drain(ctx context.Context, drained func() error) error {
	a.update(func() { a.drains++ })
	defer a.update(func() { a.drains-- })
	if !a.await(ctx, func() bool { return a.busy == 0 }) {
		return fmt.Errorf("wait for running jobs: %w", ctx.Err())
	}
	return drained()
}

func (a *pollActivity) update(change func()) {
	a.mu.Lock()
	defer a.mu.Unlock()
	change()
	close(a.changed)
	a.changed = make(chan struct{})
}

func (a *pollActivity) await(ctx context.Context, reached func() bool) bool {
	for {
		a.mu.Lock()
		done, changed := reached(), a.changed
		a.mu.Unlock()
		if done {
			return true
		}
		select {
		case <-ctx.Done():
			return false
		case <-changed:
		}
	}
}

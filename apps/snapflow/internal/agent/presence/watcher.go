// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package presence

import (
	"context"
	"log/slog"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	"github.com/snapflowio/microvm-go"
)

const (
	idleAfter           = 10 * time.Minute
	checkInterval       = time.Minute
	firstSignalTimeout  = 2 * time.Second
	busyGPUUsagePercent = 30
)

type Dependencies struct {
	HasGPU        bool
	NoticesGPUUse func() bool
	GPUCards      func() ([]microvm.GPUCard, error)
	GPUUsage      func(ctx context.Context) (map[string]int, error)
}

type Watcher struct {
	dependencies Dependencies
	log          *slog.Logger
	userActive   atomic.Bool
	signals      chan struct{}
	changes      chan struct{}
	unsubscribe  func() error

	mu       sync.Mutex
	lastUsed time.Time
	reported bool
}

func Open(ctx context.Context, dependencies Dependencies) (*Watcher, error) {
	watcher := &Watcher{
		dependencies: dependencies,
		log:          slog.Default().With(slog.String("component", "host presence")),
		signals:      make(chan struct{}, 1),
		changes:      make(chan struct{}, 1),
	}
	watcher.userActive.Store(true)
	unsubscribe, err := subscribe(func(active bool) {
		watcher.userActive.Store(active)
		watcher.Refresh()
	})
	if err != nil {
		return nil, err
	}
	watcher.unsubscribe = unsubscribe
	waitCtx, cancel := context.WithTimeout(ctx, firstSignalTimeout)
	defer cancel()
	select {
	case <-watcher.signals:
	case <-waitCtx.Done():
	}
	return watcher, ctx.Err()
}

func (w *Watcher) Close() error {
	return w.unsubscribe()
}

func (w *Watcher) Refresh() {
	notify(w.signals)
}

func (w *Watcher) Changed() <-chan struct{} {
	return w.changes
}

func (w *Watcher) Present() bool {
	if !w.dependencies.HasGPU {
		return false
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.userActive.Load() {
		w.lastUsed = time.Now()
	}
	return !w.lastUsed.IsZero() && time.Since(w.lastUsed) < idleAfter
}

func (w *Watcher) Run(ctx context.Context) error {
	ticker := time.NewTicker(checkInterval)
	defer ticker.Stop()
	for {
		w.announce()
		select {
		case <-ctx.Done():
			return nil
		case <-w.signals:
		case <-ticker.C:
			if err := w.noticeGPUUse(ctx); err != nil {
				w.log.WarnContext(ctx, "Could not check whether the host uses the GPU", "error", err)
			}
		}
	}
}

func (w *Watcher) announce() {
	present := w.Present()
	w.mu.Lock()
	changed := present != w.reported
	w.reported = present
	w.mu.Unlock()
	if changed {
		notify(w.changes)
	}
}

func (w *Watcher) noticeGPUUse(ctx context.Context) error {
	if !w.dependencies.NoticesGPUUse() {
		return nil
	}
	cards, err := w.dependencies.GPUCards()
	if err != nil {
		return err
	}
	cards = slices.DeleteFunc(cards, func(card microvm.GPUCard) bool {
		return !card.DrawsScreen || card.State != microvm.GPUCardFree
	})
	if len(cards) == 0 {
		return nil
	}
	usage, err := w.dependencies.GPUUsage(ctx)
	if err != nil {
		return err
	}
	if slices.ContainsFunc(cards, func(card microvm.GPUCard) bool { return usage[card.ID] >= busyGPUUsagePercent }) {
		w.mu.Lock()
		w.lastUsed = time.Now()
		w.mu.Unlock()
	}
	return nil
}

func notify(channel chan struct{}) {
	select {
	case channel <- struct{}{}:
	default:
	}
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package speedtest

import (
	"context"
	"errors"
	"slices"
	"sync"
	"time"

	"github.com/google/uuid"
)

const (
	uploadGrace     = 10 * time.Second
	maximumTurnTime = 2 * (maximumSeconds*time.Second + transferDeadlineGrace)
)

var errOutOfTurn = errors.New("another benchmark is using the speedtest")

type turn struct {
	benchmarkID uuid.UUID
	started     chan struct{}
	startedAt   time.Time
	idleUntil   time.Time
	requests    int
}

type turnQueue struct {
	mutex   sync.Mutex
	current *turn
	waiting []*turn
}

func (queue *turnQueue) join(ctx context.Context, benchmarkID uuid.UUID) (*turn, error) {
	joined := queue.enqueue(benchmarkID)
	select {
	case <-joined.started:
		return joined, nil
	case <-ctx.Done():
		queue.leave(joined, 0)
		return nil, ctx.Err()
	}
}

func (queue *turnQueue) joinNow(benchmarkID uuid.UUID) (*turn, error) {
	queue.mutex.Lock()
	defer queue.mutex.Unlock()
	if queue.current == nil {
		queue.waiting = append(queue.waiting, newTurn(benchmarkID))
		queue.startNext()
	}
	if !queue.current.accepts(benchmarkID) {
		return nil, errOutOfTurn
	}
	queue.current.requests++
	return queue.current, nil
}

func (queue *turnQueue) enqueue(benchmarkID uuid.UUID) *turn {
	queue.mutex.Lock()
	defer queue.mutex.Unlock()
	if queue.current != nil && queue.current.accepts(benchmarkID) {
		queue.current.requests++
		return queue.current
	}
	position := slices.IndexFunc(queue.waiting, func(waiting *turn) bool {
		return waiting.benchmarkID == benchmarkID
	})
	if position < 0 {
		position = len(queue.waiting)
		queue.waiting = append(queue.waiting, newTurn(benchmarkID))
	}
	joined := queue.waiting[position]
	joined.requests++
	if queue.current == nil {
		queue.startNext()
	}
	return joined
}

func (queue *turnQueue) leave(left *turn, grace time.Duration) {
	queue.mutex.Lock()
	defer queue.mutex.Unlock()
	left.requests--
	if left.requests > 0 {
		return
	}
	if left != queue.current {
		queue.waiting = slices.DeleteFunc(queue.waiting, func(waiting *turn) bool { return waiting == left })
		return
	}
	if grace == 0 {
		queue.startNext()
		return
	}
	left.idleUntil = time.Now().Add(grace)
	time.AfterFunc(grace, func() { queue.endIdle(left) })
}

func (queue *turnQueue) endIdle(idle *turn) {
	queue.mutex.Lock()
	defer queue.mutex.Unlock()
	if queue.current != idle || idle.requests > 0 || time.Now().Before(idle.idleUntil) {
		return
	}
	queue.startNext()
}

func (queue *turnQueue) startNext() {
	queue.current = nil
	if len(queue.waiting) == 0 {
		return
	}
	queue.current = queue.waiting[0]
	queue.waiting = slices.Delete(queue.waiting, 0, 1)
	queue.current.startedAt = time.Now()
	close(queue.current.started)
}

func newTurn(benchmarkID uuid.UUID) *turn {
	return &turn{benchmarkID: benchmarkID, started: make(chan struct{})}
}

func (current *turn) accepts(benchmarkID uuid.UUID) bool {
	return current.benchmarkID == benchmarkID && time.Since(current.startedAt) < maximumTurnTime
}

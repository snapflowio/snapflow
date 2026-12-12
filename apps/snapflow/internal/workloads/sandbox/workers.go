// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

type work struct {
	sandboxID string
	desired   *apiclient.DesiredSandbox
	withheld  bool
	revision  int64
	expiresAt time.Time
}

func (item work) authorized(now time.Time) bool {
	return now.Before(item.expiresAt)
}

type outcome int

const (
	outcomeSettled outcome = iota
	outcomeRetry
	outcomeRemoved
)

type syncFunc func(context.Context, work) outcome

var errAuthorizationExpired = errors.New("the desired state authorizing the sandbox operation expired")

type worker struct {
	pending *work
	wake    chan struct{}
	active  *operation
}

type operation struct {
	item   work
	cancel context.CancelCauseFunc
	lease  *time.Timer
}

func (item work) supersedes(running work) bool {
	if item.withheld {
		return running.desired == nil
	}
	if running.desired == nil {
		return false
	}
	if item.desired == nil {
		return true
	}
	return item.desired.AssignmentGeneration != running.desired.AssignmentGeneration ||
		item.desired.Lifecycle != running.desired.Lifecycle ||
		forcesStop(item.desired) && !forcesStop(running.desired)
}

type workerPool struct {
	ctx         context.Context
	synchronize syncFunc
	mu          sync.Mutex
	workers     map[string]*worker
	stopped     chan struct{}
	stopping    bool
	group       sync.WaitGroup
}

func newWorkerPool(ctx context.Context, synchronize syncFunc) *workerPool {
	return &workerPool{ctx: ctx, synchronize: synchronize, workers: make(map[string]*worker), stopped: make(chan struct{})}
}

func (pool *workerPool) update(item work) {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	if pool.stopping {
		return
	}
	current, found := pool.workers[item.sandboxID]
	if !found {
		current = &worker{wake: make(chan struct{}, 1)}
		pool.workers[item.sandboxID] = current
		pool.group.Go(func() { pool.run(item.sandboxID, current) })
	}
	current.pending = &item
	if current.active != nil {
		current.active.renew(item)
	}
	select {
	case current.wake <- struct{}{}:
	default:
	}
}

func (pool *workerPool) stop() {
	pool.mu.Lock()
	if !pool.stopping {
		pool.stopping = true
		close(pool.stopped)
	}
	pool.mu.Unlock()
	pool.group.Wait()
}

func (pool *workerPool) run(sandboxID string, current *worker) {
	backoff := reconnect.DefaultBackoff()
	var retry *time.Timer
	var retryFired <-chan time.Time
	var last work
	for {
		select {
		case <-pool.stopped:
			stopTimer(retry)
			return
		case <-current.wake:
		case <-retryFired:
		}
		select {
		case <-pool.stopped:
			stopTimer(retry)
			return
		default:
		}
		stopTimer(retry)
		retry, retryFired = nil, nil
		last = pool.take(current, last)
		switch pool.operate(pool.ctx, current, last) {
		case outcomeRetry:
			retry = time.NewTimer(backoff.Next())
			retryFired = retry.C
		case outcomeRemoved:
			if pool.retire(sandboxID, current) {
				return
			}
		default:
			backoff.Reset()
		}
	}
}

func (pool *workerPool) operate(parent context.Context, current *worker, item work) outcome {
	ctx, cancel := context.WithCancelCause(parent)
	active := &operation{item: item, cancel: cancel}
	active.lease = time.AfterFunc(time.Until(item.expiresAt), func() { cancel(errAuthorizationExpired) })
	pool.mu.Lock()
	current.active = active
	pool.mu.Unlock()
	defer func() {
		pool.mu.Lock()
		current.active = nil
		pool.mu.Unlock()
		active.lease.Stop()
		cancel(nil)
	}()
	return pool.synchronize(ctx, item)
}

func (active *operation) renew(item work) {
	if item.supersedes(active.item) {
		active.cancel(errSuperseded)
		return
	}
	if item.expiresAt.After(active.item.expiresAt) {
		active.item.expiresAt = item.expiresAt
		active.lease.Reset(time.Until(item.expiresAt))
	}
}

func (pool *workerPool) take(current *worker, last work) work {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	if current.pending == nil {
		return last
	}
	item := *current.pending
	current.pending = nil
	return item
}

func (pool *workerPool) retire(sandboxID string, current *worker) bool {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	if current.pending != nil {
		return false
	}
	delete(pool.workers, sandboxID)
	return true
}

func stopTimer(timer *time.Timer) {
	if timer != nil {
		timer.Stop()
	}
}

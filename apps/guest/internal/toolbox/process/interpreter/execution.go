// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package interpreter

import (
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/guest/internal/httpx"
)

const workerEndedReason = "worker process ended"

type executionOutcome int

const (
	executionRunning executionOutcome = iota
	executionCompleted
	executionTimedOut
	executionLost
)

type execution struct {
	client   *httpx.WebSocketQueue
	finished chan struct{}
	outcome  executionOutcome
}

func (w *worker) enqueue(job execJob) {
	select {
	case w.queue <- job:
		select {
		case <-w.done:
			w.rejectQueued()
		default:
		}
	case <-w.done:
		w.reject(job)
	}
}

func (w *worker) processQueue() {
	for {
		select {
		case <-w.done:
			w.rejectQueued()
			return
		case job := <-w.queue:
			w.run(job)
		}
	}
}

func (w *worker) rejectQueued() {
	for {
		select {
		case job := <-w.queue:
			w.reject(job)
		default:
			return
		}
	}
}

func (w *worker) reject(job execJob) {
	if err := job.socket.Close(httpx.CloseGoingAway, workerEndedReason); err != nil {
		w.logger.Debug("Failed to reject an interpreter job", "error", err)
	}
}

func (w *worker) run(job execJob) {
	select {
	case <-w.done:
		w.reject(job)
		return
	case readErr := <-job.inbound:
		w.logger.Debug("Skipped an interpreter job whose client already left", "error", readErr)
		if err := job.socket.CloseNow(); err != nil {
			w.logger.Debug("Failed to close an abandoned interpreter WebSocket", "error", err)
		}
		return
	default:
	}
	client := w.attachClient(job)
	switch w.execute(job, client) {
	case executionTimedOut:
		client.Finish(WebSocketCloseTimeout, "")
	case executionLost:
		<-w.done
		client.Finish(httpx.CloseGoingAway, workerEndedReason+": "+w.cmd.ProcessState.String())
	default:
		client.Finish(httpx.CloseNormal, "")
	}
}

func (w *worker) attachClient(job execJob) *httpx.WebSocketQueue {
	clientID := uuid.NewString()
	client := httpx.NewWebSocketQueue(job.socket, clientSendCapacity, w.logger.With("clientId", clientID))
	w.logger.Debug("Client attached to interpreter worker", "clientId", clientID)
	go func() {
		readErr := <-job.inbound
		w.logger.Debug("Interpreter WebSocket read ended", "clientId", clientID, "error", readErr)
		client.Close()
	}()
	return client
}

func (w *worker) execute(job execJob, client *httpx.WebSocketQueue) executionOutcome {
	current := &execution{client: client, finished: make(chan struct{})}
	w.setActive(current)
	defer w.setActive(nil)

	if err := w.send(WorkerCommand{Code: job.code, Envs: job.envs}); err != nil {
		w.logger.Debug("Interpreter worker no longer accepts commands", "error", err)
		w.signal(syscall.SIGKILL)
		return executionLost
	}
	if w.await(current, job.timeout, client.Done()) {
		return current.outcome
	}
	w.signal(syscall.SIGINT)
	if w.await(current, gracePeriod, nil) && current.outcome != executionLost {
		return current.outcome
	}
	w.signal(syscall.SIGKILL)
	<-w.done
	return executionTimedOut
}

func (w *worker) await(current *execution, timeout time.Duration, abandoned <-chan struct{}) bool {
	var expired <-chan time.Time
	if timeout > 0 {
		timer := time.NewTimer(timeout)
		defer timer.Stop()
		expired = timer.C
	}
	select {
	case <-current.finished:
		return true
	case <-w.done:
		w.finish(executionLost)
		return true
	case <-expired:
		return false
	case <-abandoned:
		return false
	}
}

func (w *worker) setActive(current *execution) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.active = current
}

func (w *worker) finish(outcome executionOutcome) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.active == nil || w.active.outcome != executionRunning {
		return
	}
	w.active.outcome = outcome
	close(w.active.finished)
}

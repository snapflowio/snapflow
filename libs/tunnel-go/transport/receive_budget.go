// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package transport

import (
	"container/list"
	"errors"
	"io"
	"log/slog"
	"sync"
	"sync/atomic"
	"time"
)

const consumedBytesPerWindowGrowth = 2

var (
	ErrReceiveBudgetExhausted = errors.New("tunnel stream ended because its reader stalled while the receive budget was full")
	errReceiveBudgetLimit     = errors.New("receive budget must hold at least one full stream window")
	errReceiveBudgetMissing   = errors.New("tunnel sessions require a receive budget")
)

type ReceiveBudget struct {
	mu      sync.Mutex
	limit   int64
	used    int64
	stalled list.List
}

func NewReceiveBudget(limit int64) (*ReceiveBudget, error) {
	if limit < maxStreamReceiveWindow {
		return nil, errReceiveBudgetLimit
	}
	return &ReceiveBudget{limit: limit}, nil
}

type sessionReceiveBudget struct {
	process *ReceiveBudget
	used    int64
}

type budgetedStream struct {
	inner    atomic.Pointer[carrierStream]
	session  *sessionReceiveBudget
	consumed int64
	charge   int64
	entry    *list.Element
	closed   bool
}

func (session *sessionReceiveBudget) track(stream carrierStream) Stream {
	tracked := &budgetedStream{session: session}
	tracked.inner.Store(&stream)
	session.process.hold(tracked, 0)
	return tracked
}

func (budget *ReceiveBudget) hold(stream *budgetedStream, consumed int) {
	budget.mu.Lock()
	defer budget.mu.Unlock()
	if stream.closed {
		return
	}
	budget.releaseLocked(stream)
	stream.consumed += int64(consumed)
	stream.charge = min(
		initialStreamReceiveWindow+consumedBytesPerWindowGrowth*stream.consumed,
		maxStreamReceiveWindow,
	)
	stream.entry = budget.stalled.PushBack(stream)
	budget.used += stream.charge
	stream.session.used += stream.charge
	budget.evictLocked(stream.session)
}

func (budget *ReceiveBudget) release(stream *budgetedStream, closed bool) {
	budget.mu.Lock()
	defer budget.mu.Unlock()
	stream.closed = stream.closed || closed
	budget.releaseLocked(stream)
}

func (budget *ReceiveBudget) releaseLocked(stream *budgetedStream) {
	if stream.entry == nil {
		return
	}
	budget.stalled.Remove(stream.entry)
	budget.used -= stream.charge
	stream.session.used -= stream.charge
	stream.entry = nil
}

func (budget *ReceiveBudget) evictLocked(session *sessionReceiveBudget) {
	var next *list.Element
	for entry := budget.stalled.Front(); entry != nil; entry = next {
		next = entry.Next()
		processFull := budget.used > budget.limit
		if !processFull && session.used <= sessionReceiveBudgetBytes {
			return
		}
		candidate, ok := entry.Value.(*budgetedStream)
		if !ok || (!processFull && candidate.session != session) {
			continue
		}
		candidate.closed = true
		budget.releaseLocked(candidate)
		var ended carrierStream = endedStream{}
		go abortStalledStream(*candidate.inner.Swap(&ended))
	}
}

func abortStalledStream(stream carrierStream) {
	if err := stream.abort(); err != nil {
		slog.Debug("abort stalled tunnel stream", "error", err)
	}
}

func (stream *budgetedStream) current() carrierStream {
	return *stream.inner.Load()
}

func (stream *budgetedStream) Read(destination []byte) (int, error) {
	stream.session.process.release(stream, false)
	read, err := stream.current().Read(destination)
	if !errors.Is(err, io.EOF) {
		stream.session.process.hold(stream, read)
	}
	return read, err
}

func (stream *budgetedStream) Write(payload []byte) (int, error) {
	return stream.current().Write(payload)
}

func (stream *budgetedStream) CloseWrite() error {
	return stream.current().CloseWrite()
}

func (stream *budgetedStream) Close() error {
	stream.session.process.release(stream, true)
	return stream.current().Close()
}

func (stream *budgetedStream) SetDeadline(deadline time.Time) error {
	return stream.current().SetDeadline(deadline)
}

func (stream *budgetedStream) SetReadDeadline(deadline time.Time) error {
	return stream.current().SetReadDeadline(deadline)
}

func (stream *budgetedStream) SetWriteDeadline(deadline time.Time) error {
	return stream.current().SetWriteDeadline(deadline)
}

type endedStream struct{}

func (endedStream) Read([]byte) (int, error)         { return 0, ErrReceiveBudgetExhausted }
func (endedStream) Write([]byte) (int, error)        { return 0, ErrReceiveBudgetExhausted }
func (endedStream) SetDeadline(time.Time) error      { return ErrReceiveBudgetExhausted }
func (endedStream) SetReadDeadline(time.Time) error  { return ErrReceiveBudgetExhausted }
func (endedStream) SetWriteDeadline(time.Time) error { return ErrReceiveBudgetExhausted }
func (endedStream) CloseWrite() error                { return nil }
func (endedStream) Close() error                     { return nil }
func (endedStream) abort() error                     { return nil }

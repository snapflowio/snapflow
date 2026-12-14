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

package stallwatch

import (
	"context"
	"errors"
	"fmt"
	"io"
	"sync"
	"sync/atomic"
	"time"
)

const Window = 5 * time.Minute

var ErrStalled = fmt.Errorf("the transfer stopped making progress: %w", context.DeadlineExceeded)

type Watchdog struct {
	ctx          context.Context
	cancel       context.CancelCauseFunc
	window       time.Duration
	started      time.Time
	lastProgress atomic.Int64
	mu           sync.Mutex
	timer        *time.Timer
	stopped      bool
}

func Watch(ctx context.Context, window time.Duration) (context.Context, *Watchdog) {
	watched, cancel := context.WithCancelCause(ctx)
	watchdog := &Watchdog{ctx: watched, cancel: cancel, window: window, started: time.Now()}
	watchdog.mu.Lock()
	watchdog.timer = time.AfterFunc(window, watchdog.check)
	watchdog.mu.Unlock()
	return watched, watchdog
}

func (w *Watchdog) Progress() {
	w.lastProgress.Store(int64(time.Since(w.started)))
}

func (w *Watchdog) Stop() {
	w.mu.Lock()
	w.stopped = true
	w.timer.Stop()
	w.mu.Unlock()
	w.cancel(nil)
}

func (w *Watchdog) Stalled() bool {
	return errors.Is(context.Cause(w.ctx), ErrStalled)
}

func (w *Watchdog) Err(err error) error {
	if err == nil || errors.Is(err, io.EOF) || errors.Is(err, ErrStalled) || !w.Stalled() {
		return err
	}
	return fmt.Errorf("%w after %s without progress: %w", ErrStalled, w.window, err)
}

func (w *Watchdog) Reader(source io.Reader) io.Reader {
	return reader{source: source, watchdog: w}
}

func (w *Watchdog) check() {
	idle := time.Since(w.started) - time.Duration(w.lastProgress.Load())
	if idle >= w.window {
		w.cancel(ErrStalled)
		return
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if !w.stopped && w.ctx.Err() == nil {
		w.timer.Reset(w.window - idle)
	}
}

type reader struct {
	source   io.Reader
	watchdog *Watchdog
}

func (r reader) Read(buffer []byte) (int, error) {
	count, err := r.source.Read(buffer)
	if count > 0 {
		r.watchdog.Progress()
	}
	return count, r.watchdog.Err(err)
}

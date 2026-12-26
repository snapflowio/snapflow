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

package volumes

import (
	"context"
	"errors"
	"fmt"
	"sync"
)

var errVolumeNeeded = errors.New("another operation needs the volume")

type volumeLock struct {
	sync.RWMutex
	mu             sync.Mutex
	waitingWriters int
	reads          map[*interruptibleRead]struct{}
}

type interruptibleRead struct {
	interrupt context.CancelCauseFunc
}

func (l *volumeLock) Lock() {
	l.mu.Lock()
	l.waitingWriters++
	for read := range l.reads {
		read.interrupt(errVolumeNeeded)
	}
	l.mu.Unlock()
	l.RWMutex.Lock()
	l.mu.Lock()
	l.waitingWriters--
	l.mu.Unlock()
}

func (l *volumeLock) readUntilNeeded(ctx context.Context, use func(ctx context.Context) error) error {
	readCtx, interrupt := context.WithCancelCause(ctx)
	defer interrupt(nil)
	read := &interruptibleRead{interrupt: interrupt}
	if !l.register(read) {
		return fmt.Errorf("%w: %w", ErrInUse, errVolumeNeeded)
	}
	defer l.unregister(read)
	l.RLock()
	defer l.RUnlock()
	err := use(readCtx)
	if err != nil && errors.Is(context.Cause(readCtx), errVolumeNeeded) {
		return fmt.Errorf("%w: %w", ErrInUse, errVolumeNeeded)
	}
	return err
}

func (l *volumeLock) register(read *interruptibleRead) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.waitingWriters > 0 {
		return false
	}
	if l.reads == nil {
		l.reads = make(map[*interruptibleRead]struct{})
	}
	l.reads[read] = struct{}{}
	return true
}

func (l *volumeLock) unregister(read *interruptibleRead) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.reads, read)
}

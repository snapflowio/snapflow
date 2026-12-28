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

//go:build linux

package logging

import (
	"context"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/tunnel-go/stallwatch"
)

const logDeliveryStallWindow = 10 * time.Second

type MachineReader struct {
	ring      *Ring
	progress  chan struct{}
	delivered chan struct{}
	once      sync.Once
}

func NewMachineReader(ring *Ring) *MachineReader {
	return &MachineReader{ring: ring, progress: make(chan struct{}, 1), delivered: make(chan struct{})}
}

func (r *MachineReader) ReadLogs(ctx context.Context, from uint64, follow bool, emit func([]guest.LogRecord) error) error {
	err := r.ring.ReadLogs(ctx, from, follow, func(records []guest.LogRecord) error {
		if err := emit(records); err != nil {
			return err
		}
		select {
		case r.progress <- struct{}{}:
		default:
		}
		return nil
	})
	if err == nil && follow && ctx.Err() == nil {
		r.once.Do(func() { close(r.delivered) })
	}
	return err
}

func (r *MachineReader) AwaitDelivery(ctx context.Context) {
	watched, watchdog := stallwatch.Watch(ctx, logDeliveryStallWindow)
	defer watchdog.Stop()
	for {
		select {
		case <-r.delivered:
			return
		case <-r.progress:
			watchdog.Progress()
		case <-watched.Done():
			Log("the machine did not read the last workload logs: %v", context.Cause(watched))
			return
		}
	}
}

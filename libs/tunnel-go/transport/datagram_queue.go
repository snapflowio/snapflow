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
	"errors"
	"log/slog"
	"sync"
)

const datagramSendQueueFrames = 128

var (
	ErrDatagramQueueFull = errors.New("tunnel datagram send queue is full")
	errSessionClosed     = errors.New("tunnel session is closed")
)

type datagramSendQueue struct {
	admission sync.Mutex
	frames    chan []byte
	writer    sync.Once
}

func newDatagramSendQueue() *datagramSendQueue {
	return &datagramSendQueue{frames: make(chan []byte, datagramSendQueueFrames)}
}

func (queue *datagramSendQueue) enqueue(peer carrier, frames [][]byte) error {
	if peer.context().Err() != nil {
		return errSessionClosed
	}
	queue.writer.Do(func() { go queue.write(peer) })
	queue.admission.Lock()
	defer queue.admission.Unlock()
	if cap(queue.frames)-len(queue.frames) < len(frames) {
		return ErrDatagramQueueFull
	}
	for _, frame := range frames {
		queue.frames <- frame
	}
	return nil
}

func (queue *datagramSendQueue) write(peer carrier) {
	stopped := peer.context().Done()
	for {
		select {
		case <-stopped:
			return
		case frame := <-queue.frames:
			if err := peer.sendDatagram(frame); err != nil {
				slog.Debug("drop tunnel datagram", "error", err)
			}
		}
	}
}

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
	"bytes"
	"cmp"
	"context"
	"fmt"
	"io"
	"os"
	"slices"
	"sync"
	"time"
	"unsafe"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	containerLogRingBytes    = 4 << 20
	logRecordOverheadBytes   = int(unsafe.Sizeof(guest.LogRecord{}))
	logReadBatchRecords      = 512
	WorkloadOutputDrainDelay = 10 * time.Second
)

type containerLogRing struct {
	records []guest.LogRecord
	bytes   int
}

type Ring struct {
	mu         sync.Mutex
	seq        uint64
	containers map[string]*containerLogRing
	changed    chan struct{}
	closed     bool
	console    bool
}

func NewRing(console bool) *Ring {
	return &Ring{console: console, containers: make(map[string]*containerLogRing), changed: make(chan struct{})}
}

func (r *Ring) append(container string, stream guest.OutputStream, data []byte) {
	if len(data) == 0 {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.closed {
		return
	}
	ring := r.containers[container]
	if ring == nil {
		ring = &containerLogRing{}
		r.containers[container] = ring
	}
	now := time.Now().UTC()
	for chunk := range slices.Chunk(data, guest.MaximumLogRecordBytes) {
		r.seq++
		ring.records = append(ring.records, guest.LogRecord{Seq: r.seq, Container: container, Stream: stream, Time: now, Data: bytes.Clone(chunk)})
		ring.bytes += len(chunk) + logRecordOverheadBytes
	}
	ring.evict()
	r.notifyLocked()
}

func (ring *containerLogRing) evict() {
	drop := 0
	for ring.bytes > containerLogRingBytes && drop < len(ring.records)-1 {
		ring.bytes -= len(ring.records[drop].Data) + logRecordOverheadBytes
		drop++
	}
	clear(ring.records[:drop])
	ring.records = ring.records[drop:]
}

func (r *Ring) notifyLocked() {
	close(r.changed)
	r.changed = make(chan struct{})
}

func (r *Ring) Close() {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.closed {
		return
	}
	r.closed = true
	r.notifyLocked()
}

func (r *Ring) read(from uint64) ([]guest.LogRecord, <-chan struct{}, bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	var batch []guest.LogRecord
	for _, ring := range r.containers {
		start, _ := slices.BinarySearchFunc(ring.records, from, func(record guest.LogRecord, seq uint64) int {
			return cmp.Compare(record.Seq, seq)
		})
		batch = append(batch, ring.records[start:min(len(ring.records), start+logReadBatchRecords)]...)
	}
	slices.SortFunc(batch, func(left, right guest.LogRecord) int { return cmp.Compare(left.Seq, right.Seq) })
	return batch[:min(len(batch), logReadBatchRecords)], r.changed, r.closed
}

func (r *Ring) ReadLogs(ctx context.Context, from uint64, follow bool, emit func([]guest.LogRecord) error) error {
	for {
		batch, changed, closed := r.read(from)
		if len(batch) > 0 {
			if err := emit(batch); err != nil {
				return err
			}
			from = batch[len(batch)-1].Seq + 1
			continue
		}
		if !follow || closed {
			return nil
		}
		select {
		case <-changed:
		case <-ctx.Done():
			return nil
		}
	}
}

func (r *Ring) Stdout(container string, extra ...io.Writer) io.Writer {
	return r.stream(os.Stdout, container, guest.OutputStdout, extra)
}

func (r *Ring) Stderr(container string, extra ...io.Writer) io.Writer {
	return r.stream(os.Stderr, container, guest.OutputStderr, extra)
}

func (r *Ring) stream(console io.Writer, container string, stream guest.OutputStream, extra []io.Writer) io.Writer {
	writers := append(slices.Clone(extra), ringWriter{ring: r, container: container, stream: stream})
	if r.console {
		writers = append(writers, console)
	}
	return io.MultiWriter(writers...)
}

func (r *Ring) Annotate(container, format string, args ...any) {
	line := fmt.Sprintf(format, args...)
	Log("%s %s", guest.WorkloadHookLogPrefix, line)
	r.append(container, guest.OutputSystem, []byte(guest.WorkloadHookLogPrefix+" "+line+"\n"))
}

type ringWriter struct {
	ring      *Ring
	container string
	stream    guest.OutputStream
}

func (w ringWriter) Write(data []byte) (int, error) {
	w.ring.append(w.container, w.stream, data)
	return len(data), nil
}

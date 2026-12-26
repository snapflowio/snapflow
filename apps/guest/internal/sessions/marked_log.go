// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"errors"
	"io"
	"os"
	"sync"
)

const truncationNotice = stderrMarker + "\n[output truncated: the log size limit was reached]\n"

type markedLog struct {
	mu        sync.Mutex
	file      *os.File
	limit     int
	written   int
	truncated bool
	closed    bool
	writeErr  error
	changed   chan struct{}
}

type markedLogStream struct {
	log    *markedLog
	marker string
}

func newMarkedLog(limit int) *markedLog {
	return &markedLog{limit: limit, changed: make(chan struct{})}
}

func (l *markedLog) attach(file *os.File) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.file = file
}

func (l *markedLog) appended() <-chan struct{} {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.changed
}

func (l *markedLog) stream(marker string) io.Writer {
	return markedLogStream{log: l, marker: marker}
}

func (stream markedLogStream) Write(data []byte) (int, error) {
	stream.log.append(stream.marker, data)
	return len(data), nil
}

func (l *markedLog) append(marker string, data []byte) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.file == nil || l.closed || l.truncated || l.writeErr != nil || len(data) == 0 {
		return
	}
	if l.written+len(marker)+len(data) > l.limit-len(truncationNotice) {
		l.truncated = true
		if l.written+len(truncationNotice) <= l.limit {
			l.write([]byte(truncationNotice))
		}
		return
	}
	l.write(append([]byte(marker), data...))
}

func (l *markedLog) write(data []byte) {
	written, err := l.file.Write(data)
	l.written += written
	l.writeErr = err
	close(l.changed)
	l.changed = make(chan struct{})
}

func (l *markedLog) isTruncated() bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.truncated
}

func (l *markedLog) Close() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.file == nil || l.closed {
		return nil
	}
	l.closed = true
	return errors.Join(l.writeErr, l.file.Close())
}

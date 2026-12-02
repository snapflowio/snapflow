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

package guest

import (
	"errors"
	"io"
	"os"
	"sync"
)

const (
	WorkloadLogDirectory = "/run/snapflow/workload"
	LogOutputFile        = "output.log"
	LogExitCodeFile      = "exit_code"
	LogStdoutMarker      = "\x01\x01\x01"
	LogStderrMarker      = "\x02\x02\x02"
	LogTruncationNotice  = LogStderrMarker + "\n[output truncated: the log size limit was reached]\n"
)

type MarkedLog struct {
	mu        sync.Mutex
	file      *os.File
	limit     int
	written   int
	truncated bool
	closed    bool
	writeErr  error
}

type markedLogStream struct {
	log    *MarkedLog
	marker string
}

func NewMarkedLog(file *os.File, limit int) *MarkedLog {
	return &MarkedLog{file: file, limit: limit}
}

func (l *MarkedLog) Stream(marker string) io.Writer {
	return markedLogStream{log: l, marker: marker}
}

func (stream markedLogStream) Write(data []byte) (int, error) {
	stream.log.append(stream.marker, data)
	return len(data), nil
}

func (l *MarkedLog) append(marker string, data []byte) {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.closed || l.truncated || l.writeErr != nil || len(data) == 0 {
		return
	}
	if l.written+len(marker)+len(data) > l.limit-len(LogTruncationNotice) {
		l.truncated = true
		if l.written+len(LogTruncationNotice) <= l.limit {
			l.write([]byte(LogTruncationNotice))
		}
		return
	}
	l.write(append([]byte(marker), data...))
}

func (l *MarkedLog) write(data []byte) {
	written, err := l.file.Write(data)
	l.written += written
	l.writeErr = err
}

func (l *MarkedLog) Truncated() bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.truncated
}

func (l *MarkedLog) Close() error {
	l.mu.Lock()
	defer l.mu.Unlock()
	if l.closed {
		return nil
	}
	l.closed = true
	return errors.Join(l.writeErr, l.file.Close())
}

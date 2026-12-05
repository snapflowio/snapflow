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
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
)

const (
	procRoot              = "/proc"
	procIOFile            = "io"
	procIOWriteBytesField = "write_bytes"
)

type vmmWriteback struct {
	logger   *slog.Logger
	pid      int
	budget   int64
	first    int64
	previous int64
	observed bool
}

func (m *Manager) observeWriteback(ctx context.Context, process cloudhypervisor.Process, budget int64) *vmmWriteback {
	writeback := &vmmWriteback{logger: m.logger, pid: process.PID, budget: budget}
	if !process.Running() {
		return writeback
	}
	written, err := processWrittenBytes(process.PID)
	if err != nil {
		m.logger.WarnContext(ctx, "could not observe the VMM writeback; a timed-out volume freeze is not retried", "pid", process.PID, "error", err)
		return writeback
	}
	writeback.first, writeback.previous, writeback.observed = written, written, true
	return writeback
}

func (writeback *vmmWriteback) advanced(ctx context.Context) bool {
	if !writeback.observed {
		return false
	}
	written, err := processWrittenBytes(writeback.pid)
	if err != nil {
		writeback.logger.WarnContext(ctx, "could not observe the VMM writeback", "pid", writeback.pid, "error", err)
		return false
	}
	if written <= writeback.previous || written-writeback.first > writeback.budget {
		return false
	}
	writeback.previous = written
	return true
}

func processWrittenBytes(pid int) (int64, error) {
	path := filepath.Join(procRoot, strconv.Itoa(pid), procIOFile)
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, fmt.Errorf("read %s: %w", path, err)
	}
	for line := range strings.Lines(string(data)) {
		field, value, found := strings.Cut(line, ":")
		if !found || field != procIOWriteBytesField {
			continue
		}
		written, err := strconv.ParseInt(strings.TrimSpace(value), 10, 64)
		if err != nil {
			return 0, fmt.Errorf("parse %s in %s: %w", procIOWriteBytesField, path, err)
		}
		return written, nil
	}
	return 0, fmt.Errorf("%s has no %s field", path, procIOWriteBytesField)
}

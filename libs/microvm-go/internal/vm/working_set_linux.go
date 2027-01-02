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

package vm

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/internal/vm/guestmemory"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/cloudhypervisor"
)

const workingSetFile = "memory-working-set.json"

func (l *Launcher) PrefetchWorkingSet(ctx context.Context, instanceID, snapshotDir string) {
	startedAt := time.Now()
	set, err := guestmemory.ReadWorkingSet(l.workingSetPath(instanceID))
	if errors.Is(err, os.ErrNotExist) {
		return
	}
	if err == nil {
		err = guestmemory.PrefetchWorkingSet(ctx, filepath.Join(snapshotDir, cloudhypervisor.SnapshotMemoryFile), set)
	}
	if err != nil {
		if ctx.Err() == nil {
			l.logger.WarnContext(ctx, "could not prefetch the recorded guest memory working set", "instance_id", instanceID, "error", err)
		}
		return
	}
	l.logger.DebugContext(ctx, "guest memory working set prefetch issued",
		"instance_id", instanceID,
		"ranges", len(set.Ranges),
		"bytes", set.Bytes(),
		"issue_ms", time.Since(startedAt).Milliseconds(),
	)
}

func (l *Launcher) RecordWorkingSet(ctx context.Context, instanceID string, pid int) {
	startedAt := time.Now()
	set, err := guestmemory.CaptureWorkingSet(pid)
	if err == nil {
		err = guestmemory.WriteWorkingSet(l.workingSetPath(instanceID), set)
	}
	if err != nil {
		l.logger.WarnContext(ctx, "could not record the restored guest memory working set", "instance_id", instanceID, "error", err)
		return
	}
	l.logger.DebugContext(ctx, "guest memory working set recorded",
		"instance_id", instanceID,
		"ranges", len(set.Ranges),
		"bytes", set.Bytes(),
		"capture_ms", time.Since(startedAt).Milliseconds(),
	)
}

func (l *Launcher) workingSetPath(instanceID string) string {
	return filepath.Join(l.paths.InstanceDir(instanceID), workingSetFile)
}

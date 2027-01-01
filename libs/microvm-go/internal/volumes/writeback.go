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
	"log/slog"

	"github.com/snapflowio/microvm-go/internal/vmm"
)

type vmmWriteback struct {
	logger   *slog.Logger
	vm       VM
	process  vmm.Process
	budget   int64
	first    int64
	previous int64
	observed bool
}

func (m *Manager) observeWriteback(ctx context.Context, instanceVM VM, process vmm.Process, budget int64) *vmmWriteback {
	writeback := &vmmWriteback{logger: m.logger, vm: instanceVM, process: process, budget: budget}
	if !m.features.WritebackObservation || !process.Running() {
		return writeback
	}
	written, err := instanceVM.WrittenBytes(ctx, process)
	if err != nil {
		m.logger.WarnContext(ctx, "could not observe the VMM writeback; a timed-out guest quiesce is not retried", "pid", process.PID, "error", err)
		return writeback
	}
	writeback.first, writeback.previous, writeback.observed = written, written, true
	return writeback
}

func (writeback *vmmWriteback) advanced(ctx context.Context) bool {
	if !writeback.observed {
		return false
	}
	written, err := writeback.vm.WrittenBytes(ctx, writeback.process)
	if err != nil {
		writeback.logger.WarnContext(ctx, "could not observe the VMM writeback", "pid", writeback.process.PID, "error", err)
		return false
	}
	if written <= writeback.previous || written-writeback.first > writeback.budget {
		return false
	}
	writeback.previous = written
	return true
}

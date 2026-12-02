// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package session

import (
	"os"
	"sync"

	"github.com/snapflowio/guest/internal/common"
)

const maximumRetainedLogBytes = 4 * common.MaxCapturedOutputBytes

type retainedCommand struct {
	command *command
	bytes   int64
}

type retention struct {
	mu       sync.Mutex
	finished []retainedCommand
	bytes    int64
}

func (r *retention) add(finished *command, size int64) []*command {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.finished = append(r.finished, retainedCommand{command: finished, bytes: size})
	r.bytes += size
	var evicted []*command
	for r.bytes > maximumRetainedLogBytes && len(r.finished) > 1 {
		oldest := r.finished[0]
		r.finished = r.finished[1:]
		r.bytes -= oldest.bytes
		evicted = append(evicted, oldest.command)
	}
	return evicted
}

func (s *Service) retain(found *session, finished *command) {
	info, err := os.Stat(finished.outputPath())
	if err != nil {
		s.logger.Debug("Failed to measure a finished command log", "sessionId", found.id, "commandId", finished.id, "error", err)
		return
	}
	for _, evicted := range found.retained.add(finished, info.Size()) {
		if err := os.RemoveAll(evicted.dir); err != nil {
			s.logger.Debug("Failed to evict a finished command log", "sessionId", found.id, "commandId", evicted.id, "error", err)
			continue
		}
		found.commands.Pop(evicted.id)
	}
}

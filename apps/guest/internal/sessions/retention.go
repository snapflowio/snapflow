// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sessions

import (
	"os"
	"slices"
	"sync"

	"github.com/snapflowio/guest/internal/shell"
)

const (
	maximumRetainedBytes = 4 * shell.MaxCapturedOutputBytes
	commandRecordBytes   = 16 << 10
)

type retainedCommand struct {
	session *session
	command *command
	bytes   int64
}

type retention struct {
	mu       sync.Mutex
	finished []retainedCommand
	bytes    int64
}

func (r *retention) add(entry retainedCommand) []retainedCommand {
	r.mu.Lock()
	defer r.mu.Unlock()
	if entry.session.logsReleased {
		return nil
	}
	r.finished = append(r.finished, entry)
	r.bytes += entry.bytes
	var evicted []retainedCommand
	for r.bytes > maximumRetainedBytes && len(r.finished) > 1 {
		oldest := r.finished[0]
		r.finished = r.finished[1:]
		r.bytes -= oldest.bytes
		evicted = append(evicted, oldest)
	}
	return evicted
}

func (r *retention) release(owner *session) {
	r.mu.Lock()
	defer r.mu.Unlock()
	owner.logsReleased = true
	r.finished = slices.DeleteFunc(r.finished, func(entry retainedCommand) bool {
		if entry.session != owner {
			return false
		}
		r.bytes -= entry.bytes
		return true
	})
}

func (s *Service) retain(found *session, finished *command) {
	size := int64(commandRecordBytes + len(finished.text))
	info, err := os.Stat(finished.outputPath())
	if err != nil {
		s.logger.Debug("Failed to measure a finished command log", "sessionId", found.id, "commandId", finished.id, "error", err)
	} else {
		size += info.Size()
	}
	for _, evicted := range s.retained.add(retainedCommand{session: found, command: finished, bytes: size}) {
		if err := removeDirectory(evicted.command.dir); err != nil {
			s.logger.Debug("Failed to evict a finished command log", "sessionId", evicted.session.id, "commandId", evicted.command.id, "error", err)
			continue
		}
		evicted.session.commands.CompareAndDelete(evicted.command.id, evicted.command)
	}
}

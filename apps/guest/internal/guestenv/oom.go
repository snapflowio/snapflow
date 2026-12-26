// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package guestenv

import (
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"path"
	"strconv"
	"syscall"
)

const (
	AgentOOMScoreAdjust = -900
	UserOOMScoreAdjust  = 0
	procSelf            = "self"
	oomScoreAdjustFile  = "oom_score_adj"
)

func ProtectAgentFromOOM() error {
	return writeOOMScoreAdjust(procSelf, AgentOOMScoreAdjust)
}

func ReleaseOOMProtection(pid int) {
	err := writeOOMScoreAdjust(strconv.Itoa(pid), UserOOMScoreAdjust)
	if err != nil && !errors.Is(err, syscall.ESRCH) && !errors.Is(err, fs.ErrNotExist) {
		slog.Warn("Failed to make a user process an ordinary OOM candidate", "pid", pid, "error", err)
	}
}

func writeOOMScoreAdjust(pid string, score int) error {
	resources, err := guestBase()
	if err != nil {
		return err
	}
	if err := writeAt(resources.proc, path.Join(pid, oomScoreAdjustFile), strconv.Itoa(score)); err != nil {
		return fmt.Errorf("set the OOM score adjustment of process %s to %d: %w", pid, score, err)
	}
	return nil
}

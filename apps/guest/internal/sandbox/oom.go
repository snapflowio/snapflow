// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"syscall"
)

const (
	AgentOOMScoreAdjust  = -900
	UserOOMScoreAdjust   = 0
	procRoot             = "/proc"
	procSelf             = "self"
	oomScoreAdjustFile   = "oom_score_adj"
	oomScoreAdjustAccess = 0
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
	path := filepath.Join(procRoot, pid, oomScoreAdjustFile)
	if err := os.WriteFile(path, []byte(strconv.Itoa(score)), oomScoreAdjustAccess); err != nil {
		return fmt.Errorf("set %s to %d: %w", path, score, err)
	}
	return nil
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"syscall"

	"github.com/shirou/gopsutil/v4/process"
)

func SignalProcessTree(ctx context.Context, logger *slog.Logger, pid int, signal syscall.Signal) {
	parent, err := process.NewProcessWithContext(ctx, int32(pid))
	if err != nil {
		logProcessTreeError(ctx, logger, pid, err)
		return
	}
	descendants, err := parent.ChildrenWithContext(ctx)
	if err != nil {
		logProcessTreeError(ctx, logger, pid, err)
		return
	}
	for _, child := range descendants {
		SignalProcessTree(ctx, logger, int(child.Pid), signal)
	}
	for _, child := range descendants {
		if err := syscall.Kill(int(child.Pid), signal); err != nil && !errors.Is(err, syscall.ESRCH) {
			logger.DebugContext(ctx, "Failed to signal descendant process", "pid", child.Pid, "signal", signal, "error", err)
		}
	}
}

func ProcessGroupRunning(ctx context.Context, group int) bool {
	if errors.Is(syscall.Kill(-group, 0), syscall.ESRCH) {
		return false
	}
	pids, err := process.PidsWithContext(ctx)
	if err != nil {
		return true
	}
	return slices.ContainsFunc(pids, func(pid int32) bool {
		memberOf, err := syscall.Getpgid(int(pid))
		if err != nil || memberOf != group {
			return false
		}
		member := &process.Process{Pid: pid}
		status, err := member.StatusWithContext(ctx)
		return err == nil && !slices.Contains(status, process.Zombie)
	})
}

func logProcessTreeError(ctx context.Context, logger *slog.Logger, pid int, err error) {
	if errors.Is(err, process.ErrorProcessNotRunning) {
		return
	}
	logger.DebugContext(ctx, "Failed to walk the process tree", "pid", pid, "error", err)
}

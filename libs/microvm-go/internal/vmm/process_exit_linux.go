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

package vmm

import (
	"context"
	"errors"
	"log/slog"
	"os"
	"os/exec"
	"syscall"
	"time"

	"golang.org/x/sys/unix"
)

func awaitProcessExit(ctx context.Context, logger *slog.Logger, process Process) bool {
	descriptor, err := unix.PidfdOpen(process.PID, unix.PIDFD_NONBLOCK)
	if errors.Is(err, unix.ESRCH) {
		return !process.Running()
	}
	if err != nil {
		logger.Warn("could not open the VMM process descriptor; polling for its exit", "pid", process.PID, "error", err)
		return pollProcessExit(ctx, process)
	}
	pidfd := os.NewFile(uintptr(descriptor), "pidfd")
	defer func() {
		if err := pidfd.Close(); err != nil {
			logger.Warn("could not close the VMM process descriptor", "pid", process.PID, "error", err)
		}
	}()
	if !process.Running() {
		return true
	}
	connection, err := pidfd.SyscallConn()
	if err != nil {
		logger.Warn("could not wait on the VMM process descriptor; polling for its exit", "pid", process.PID, "error", err)
		return pollProcessExit(ctx, process)
	}
	stop := context.AfterFunc(ctx, func() {
		if err := pidfd.SetReadDeadline(time.Now()); err != nil && !errors.Is(err, os.ErrClosed) {
			logger.Warn("could not interrupt the wait for the VMM process", "pid", process.PID, "error", err)
		}
	})
	defer stop()
	var exited bool
	err = connection.Read(func(descriptor uintptr) bool {
		ready, pollErr := unix.Poll([]unix.PollFd{{Fd: int32(descriptor), Events: unix.POLLIN}}, 0)
		exited = pollErr == nil && ready > 0
		return exited || pollErr != nil
	})
	if err != nil && ctx.Err() == nil {
		logger.Warn("could not wait for the VMM process to exit", "pid", process.PID, "error", err)
	}
	return exited || !process.Running()
}

func stoppedOnRequest(exitErr *exec.ExitError) bool {
	status, ok := exitErr.Sys().(syscall.WaitStatus)
	return ok && status.Signaled() && (status.Signal() == syscall.SIGTERM || status.Signal() == syscall.SIGKILL)
}

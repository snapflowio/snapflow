// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package shell

import (
	"errors"
	"os/exec"
	"syscall"
	"time"
)

const (
	PipeDrainTimeout = 30 * time.Second
	FailedExitCode   = -1
	SignalExitBase   = 128
)

func ExitCode(waitErr error) (int, error) {
	var exitErr *exec.ExitError
	switch {
	case waitErr == nil, errors.Is(waitErr, exec.ErrWaitDelay):
		return 0, nil
	case errors.As(waitErr, &exitErr):
		if status, ok := exitErr.Sys().(syscall.WaitStatus); ok && status.Signaled() {
			return SignalExitBase + int(status.Signal()), nil
		}
		return exitErr.ExitCode(), nil
	default:
		return FailedExitCode, waitErr
	}
}

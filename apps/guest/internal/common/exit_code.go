// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package common

import (
	"errors"
	"os/exec"
	"time"
)

const (
	PipeDrainTimeout = 30 * time.Second
	failedExitCode   = -1
)

func ExitCode(waitErr error) (int, error) {
	var exitErr *exec.ExitError
	switch {
	case waitErr == nil:
		return 0, nil
	case errors.As(waitErr, &exitErr):
		return exitErr.ExitCode(), nil
	default:
		return failedExitCode, waitErr
	}
}

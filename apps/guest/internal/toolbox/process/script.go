// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package process

import (
	"context"
	"errors"
	"time"

	common_errors "github.com/snapflowio/common-go/pkg/errors"
	"github.com/snapflowio/guest/internal/childreap"
	"github.com/snapflowio/guest/internal/common"
)

const startFailedExitCode = -1

func RunScript(ctx context.Context, reaper *childreap.Reaper, script common.ShellScript, timeoutSeconds *uint32) (common.ShellResult, error) {
	if timeoutSeconds != nil && *timeoutSeconds > 0 {
		script.Timeout = time.Duration(*timeoutSeconds) * time.Second
	}
	result, err := common.RunShellScript(ctx, reaper, script)
	if err != nil {
		message := []byte(err.Error())
		return common.ShellResult{Output: message, Stderr: message, ExitCode: startFailedExitCode}, nil
	}
	if result.TimedOut {
		return result, common_errors.NewRequestTimeoutError(errors.New("command execution timeout"))
	}
	return result, nil
}

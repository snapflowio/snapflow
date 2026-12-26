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

package vmm

import (
	"errors"
	"fmt"
	"log/slog"
	"os/exec"
	"syscall"

	"github.com/snapflowio/microvm-go/internal/guest/log"
)

const logTailBytes = 4096

func Supervise(command *exec.Cmd, name string, logger *slog.Logger) (Process, error) {
	process, err := IdentifyProcess(command.Process.Pid)
	exited := make(chan struct{})
	exit := &processExit{}
	go func() {
		exit.err = command.Wait()
		close(exited)
		logExit(logger, name, exit.err)
	}()
	process.PID = command.Process.Pid
	process.exited = exited
	process.exit = exit
	return process, err
}

func (process Process) Abort(name string, cause error) error {
	if err := abortProcess(process.PID); err != nil && !errors.Is(err, syscall.ESRCH) {
		cause = errors.Join(cause, fmt.Errorf("terminate failed %s process group: %w", name, err))
	}
	<-process.exited
	if process.exit.err != nil {
		return fmt.Errorf("%w: %w", cause, process.exit.err)
	}
	return cause
}

func logExit(logger *slog.Logger, name string, waitErr error) {
	if waitErr == nil {
		return
	}
	var exitErr *exec.ExitError
	if errors.As(waitErr, &exitErr) && stoppedOnRequest(exitErr) {
		logger.Debug("VMM process stopped", "name", name, "error", waitErr)
		return
	}
	logger.Warn("VMM process exited with an error", "name", name, "error", waitErr)
}

func WithLogTail(err error, path string) error {
	data, readErr := guestlog.ReadTail(path, logTailBytes)
	if readErr != nil || len(data) == 0 {
		return err
	}
	return fmt.Errorf("%w; vmm.log: %s", err, guestlog.Text(string(data), logTailBytes))
}

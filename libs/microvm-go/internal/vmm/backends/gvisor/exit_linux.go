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

package gvisor

import (
	"errors"
	"fmt"
	"io"
	"os/exec"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/log"
	"github.com/snapflowio/microvm-go/internal/jail"
)

const (
	runtimeLogTailBytes = 4096
	killedExitCode      = 137
	killedSignal        = "SIGKILL"
	outOfMemoryMessage  = "killed by signal 9 (SIGKILL) - out of memory"
)

var errOutOfMemory = errors.New("gVisor ran out of memory and was killed")

func (running *runningSandbox) wait(request sandboxRequest, console io.Writer) error {
	exited := make(chan error, 1)
	go func() { exited <- running.command.Wait() }()
	select {
	case <-running.requests:
		return errors.Join(running.stop(), ignoreExit(<-exited), recordOutOfMemory(request, console))
	case err := <-exited:
		if err == nil {
			return nil
		}
		return errors.Join(explainExit(err), recordOutOfMemory(request, console))
	}
}

func ignoreExit(err error) error {
	var exit *exec.ExitError
	if errors.As(err, &exit) {
		return nil
	}
	return err
}

func explainExit(err error) error {
	err = fmt.Errorf("gVisor failed: %w", err)
	for _, log := range []string{runtimeLog, panicLog} {
		tail, readErr := guestlog.ReadTail(log, runtimeLogTailBytes)
		if readErr != nil {
			err = errors.Join(err, fmt.Errorf("read %s: %w", log, readErr))
		}
		if len(tail) > 0 {
			err = fmt.Errorf("%w; %s: %s", err, log, guestlog.Text(string(tail), runtimeLogTailBytes))
		}
	}
	return err
}

func recordOutOfMemory(request sandboxRequest, console io.Writer) error {
	killed, err := jail.WatchOwnScope().Fired()
	if err != nil || !killed {
		return err
	}
	_, recorded, err := guestlog.ReadLatestExit(request.ConsolePath, 0, request.GenerationID)
	if err != nil {
		return fmt.Errorf("look for the exit record of the guest: %w", err)
	}
	if recorded {
		return nil
	}
	record := guestlog.FormatExit(guestlog.Exit{
		Code: killedExitCode, GenerationID: request.GenerationID, Message: outOfMemoryMessage,
		Signal: killedSignal, Reason: guest.TerminationOOMKilled,
	})
	if _, err := fmt.Fprintf(console, "\n%s\n", record); err != nil {
		return errors.Join(errOutOfMemory, fmt.Errorf("record that the guest ran out of memory: %w", err))
	}
	return errOutOfMemory
}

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

package launcher

import (
	"errors"
	"os"
	"os/signal"
	"syscall"

	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"golang.org/x/sys/unix"
)

const initSignalBuffer = 32

func superviseAsInit(launch preparedLaunch) int {
	signals := make(chan os.Signal, initSignalBuffer)
	signal.Notify(signals)
	pid, err := syscall.ForkExec(launch.path, launch.args, &syscall.ProcAttr{
		Env:   launch.env,
		Files: []uintptr{uintptr(unix.Stdin), uintptr(unix.Stdout), uintptr(unix.Stderr)},
	})
	if err != nil {
		logging.Log("container start failed: start %s: %v", launch.path, err)
		return launchFailureCode(err)
	}
	for received := range signals {
		if received == unix.SIGCHLD {
			if code, exited := reapChildren(pid); exited {
				return code
			}
			continue
		}
		if received == unix.SIGURG {
			continue
		}
		if systemSignal, ok := received.(syscall.Signal); ok {
			if err := unix.Kill(pid, systemSignal); err != nil && !errors.Is(err, unix.ESRCH) {
				logging.Log("forward %s to the container entrypoint: %v", received, err)
			}
		}
	}
	return process.ContainerSetupExitCode
}

func idleAsInit() int {
	signals := make(chan os.Signal, initSignalBuffer)
	signal.Notify(signals, unix.SIGCHLD, unix.SIGTERM, unix.SIGINT, unix.SIGQUIT, unix.SIGHUP)
	for received := range signals {
		if received != unix.SIGCHLD {
			return 0
		}
		reapChildren(0)
	}
	return 0
}

func reapChildren(entrypoint int) (int, bool) {
	code, exited := 0, false
	for {
		var status unix.WaitStatus
		pid, err := unix.Wait4(-1, &status, unix.WNOHANG, nil)
		if err != nil || pid <= 0 {
			return code, exited
		}
		if pid == entrypoint {
			code, exited = process.NormalizedExitCode(syscall.WaitStatus(status)), true
		}
	}
}

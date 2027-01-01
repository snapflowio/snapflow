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

package jail

import (
	"errors"
	"fmt"
	"os"
	"os/exec"
	"os/signal"
	"strconv"
	"syscall"

	"golang.org/x/sys/unix"
)

const (
	waitArgument                     = "snapflow-jail-wait"
	containedFlags                   = syscall.CLONE_NEWUSER | syscall.CLONE_NEWNS | syscall.CLONE_NEWCGROUP
	ContainedAPISocketFileDescriptor = 3
	signaledExitBase                 = 128
	waitProcessArgument              = 1
	waitArgumentCount                = 2
)

func runContained(spec Spec) error {
	if err := unix.Prctl(unix.PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0); err != nil {
		return fmt.Errorf("set no_new_privs: %w", err)
	}
	unix.CloseOnExec(APISocketFileDescriptor)
	apiSocket := os.NewFile(APISocketFileDescriptor, "api-socket")
	command := &exec.Cmd{
		Path:       spec.Executable,
		Args:       append([]string{spec.Name}, spec.Arguments...),
		Env:        []string{},
		Dir:        "/",
		Stdout:     os.Stdout,
		Stderr:     os.Stderr,
		ExtraFiles: []*os.File{apiSocket},
		SysProcAttr: &syscall.SysProcAttr{
			Cloneflags:                 containedFlags,
			UidMappings:                identityMappings(spec.UID, spec.IDSpan),
			GidMappings:                identityMappings(spec.GID, spec.IDSpan),
			GidMappingsEnableSetgroups: true,
			Credential:                 &syscall.Credential{},
			Pdeathsig:                  syscall.SIGKILL,
		},
	}
	if err := command.Start(); err != nil {
		return fmt.Errorf("start %s in its own user namespace: %w", spec.Name, err)
	}
	if err := apiSocket.Close(); err != nil {
		return fmt.Errorf("close the API socket of the jail: %w", err)
	}
	if err := dropPrivileges(spec); err != nil {
		return err
	}
	arguments := []string{waitArgument, strconv.Itoa(command.Process.Pid)}
	return fmt.Errorf("wait for %s: %w", spec.Name, unix.Exec(spec.Executable, arguments, []string{}))
}

func identityMappings(first, span uint32) []syscall.SysProcIDMap {
	return []syscall.SysProcIDMap{{ContainerID: 0, HostID: int(first), Size: int(span)}}
}

func awaitContained() {
	signal.Notify(make(chan os.Signal, 1), unix.SIGTERM, unix.SIGINT, unix.SIGHUP)
	status, err := waitContained()
	if err != nil {
		fmt.Fprintf(os.Stderr, "snapflow jail: %v\n", err)
		os.Exit(initFailureExitCode)
	}
	if status.Signaled() {
		os.Exit(signaledExitBase + int(status.Signal()))
	}
	os.Exit(status.ExitStatus())
}

func waitContained() (unix.WaitStatus, error) {
	if len(os.Args) != waitArgumentCount {
		return 0, fmt.Errorf("%w: the process to wait for is missing", ErrInvalidSpec)
	}
	process, err := strconv.Atoi(os.Args[waitProcessArgument])
	if err != nil {
		return 0, fmt.Errorf("parse the process to wait for: %w", err)
	}
	for {
		var status unix.WaitStatus
		exited, err := unix.Wait4(-1, &status, 0, nil)
		if errors.Is(err, unix.EINTR) {
			continue
		}
		if err != nil {
			return 0, fmt.Errorf("wait for the jailed process: %w", err)
		}
		if exited == process {
			return status, nil
		}
	}
}

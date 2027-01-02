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
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"syscall"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"golang.org/x/sys/unix"
)

const (
	namespaceIPC     = "ipc"
	namespaceUTS     = "uts"
	namespaceCgroup  = "cgroup"
	namespacePID     = "pid"
	namespaceNetwork = "net"
	namespaceMount   = "mnt"
)

type ExecRequest struct {
	TargetPID int              `json:"targetPid"`
	Launch    ProcessLaunch    `json:"launch"`
	Ulimits   []microvm.Ulimit `json:"ulimits,omitempty"`
}

func joinedNamespaces() []string {
	return []string{namespaceIPC, namespaceUTS, namespacePID, namespaceNetwork}
}

func StartInContainer(children *process.Reaper, command *exec.Cmd, group cgroup.Group, request ExecRequest) error {
	started := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		started <- startInNamespaces(children, command, group, request)
	}()
	return <-started
}

func startInNamespaces(children *process.Reaper, command *exec.Cmd, group cgroup.Group, request ExecRequest) error {
	if err := joinContainerNamespaces(request.TargetPID); err != nil {
		return err
	}
	command.Path = SelfExecutablePath
	command.Args = []string{containerExecArgument}
	if command.SysProcAttr == nil {
		command.SysProcAttr = &syscall.SysProcAttr{}
	}
	command.SysProcAttr.Setpgid = true
	return startWithSpec(children, command, group, request)
}

func joinContainerNamespaces(pid int) error {
	for _, namespace := range joinedNamespaces() {
		if err := joinNamespace(pid, namespace); err != nil {
			return err
		}
	}
	return nil
}

func joinNamespace(pid int, namespace string) error {
	handle, err := os.Open(procNamespacePath(pid, namespace))
	if err != nil {
		return fmt.Errorf("open the %s namespace of container process %d: %w", namespace, pid, err)
	}
	setErr := unix.Setns(int(handle.Fd()), 0)
	if err := errors.Join(setErr, handle.Close()); err != nil {
		return fmt.Errorf("join the %s namespace of container process %d: %w", namespace, pid, err)
	}
	return nil
}

func startWithSpec(children *process.Reaper, command *exec.Cmd, group cgroup.Group, spec any) error {
	reader, writer, err := os.Pipe()
	if err != nil {
		return fmt.Errorf("create the container spec pipe: %w", err)
	}
	command.ExtraFiles = append([]*os.File{reader}, command.ExtraFiles...)
	directory, err := group.Open()
	if err != nil {
		return errors.Join(err, reader.Close(), writer.Close())
	}
	command.SysProcAttr.UseCgroupFD = true
	command.SysProcAttr.CgroupFD = int(directory.Fd())
	startErr := children.Start(command)
	closeErr := errors.Join(reader.Close(), directory.Close())
	if startErr != nil {
		return errors.Join(fmt.Errorf("start container process: %w", startErr), closeErr, writer.Close())
	}
	encodeErr := json.NewEncoder(writer).Encode(spec)
	if err := errors.Join(encodeErr, writer.Close(), closeErr); err != nil {
		return fmt.Errorf("deliver the container process spec: %w", err)
	}
	return nil
}

func runContainerExec() {
	var request ExecRequest
	if err := readProcessSpec(&request); err != nil {
		failLaunch(err)
	}
	if err := errors.Join(joinNamespace(request.TargetPID, namespaceCgroup), joinContainerMounts(request.TargetPID)); err != nil {
		failLaunch(err)
	}
	if err := applyUlimits(request.Launch.Platform, request.Ulimits); err != nil {
		failLaunch(err)
	}
	launch, err := prepareLaunch(request.Launch)
	if err != nil {
		failLaunch(err)
	}
	if len(launch.args) == 0 {
		failLaunch(&launchError{code: process.CommandNotFoundExitCode, err: errors.New("no command was given")})
	}
	failLaunch(&launchError{code: process.CommandNotExecutableExitCode, err: unix.Exec(launch.path, launch.args, launch.env)})
}

func joinContainerMounts(pid int) error {
	root, err := os.Open(filepath.Join("/proc", strconv.Itoa(pid), "root"))
	if err != nil {
		return fmt.Errorf("open the container root: %w", err)
	}
	if err := unix.Unshare(unix.CLONE_FS); err != nil {
		return errors.Join(fmt.Errorf("separate the filesystem context: %w", err), root.Close())
	}
	if err := joinNamespace(pid, namespaceMount); err != nil {
		return errors.Join(err, root.Close())
	}
	if err := errors.Join(unix.Fchdir(int(root.Fd())), unix.Chroot("."), root.Close()); err != nil {
		return fmt.Errorf("enter the container root: %w", err)
	}
	return nil
}

func SetHostname(pid int, hostname string) error {
	applied := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		if err := joinNamespace(pid, namespaceUTS); err != nil {
			applied <- err
			return
		}
		if err := unix.Sethostname([]byte(hostname)); err != nil {
			applied <- fmt.Errorf("set the hostname of container process %d: %w", pid, err)
			return
		}
		applied <- nil
	}()
	return <-applied
}

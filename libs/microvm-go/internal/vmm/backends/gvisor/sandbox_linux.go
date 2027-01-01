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
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/exec"
	"os/signal"
	"syscall"

	"golang.org/x/sys/unix"
)

const (
	sandboxCreationMask    = 0o022
	sandboxFailureExitCode = 1
	sandboxArgumentCount   = 2
	privateMountOptions    = "mode=0700,size=64m"
	scratchMountOptions    = "mode=1777,size=16m"
	privateMountFlags      = unix.MS_NOSUID | unix.MS_NODEV | unix.MS_NOEXEC
	scratchMountFlags      = unix.MS_NOSUID | unix.MS_NODEV
	temporaryFilesystem    = "tmpfs"
	cgroupFilesystem       = "cgroup2"
	consoleOpenFlags       = os.O_WRONLY | os.O_APPEND
)

func Init() {
	if len(os.Args) == 0 || os.Args[0] != sandboxName {
		return
	}
	logger := slog.New(slog.NewTextHandler(os.Stderr, nil))
	if err := supervise(context.Background(), logger); err != nil {
		logger.Error("the sandbox stopped with an error", "error", err)
		os.Exit(sandboxFailureExitCode)
	}
	os.Exit(0)
}

func supervise(ctx context.Context, logger *slog.Logger) (returnErr error) {
	if len(os.Args) != sandboxArgumentCount {
		return errors.New("the sandbox request is missing")
	}
	var request sandboxRequest
	if err := json.Unmarshal([]byte(os.Args[1]), &request); err != nil {
		return fmt.Errorf("read the sandbox request: %w", err)
	}
	unix.Umask(sandboxCreationMask)
	if _, err := lockRoot(request.Root, unix.LOCK_SH); err != nil {
		return err
	}
	if err := mountPrivateDirectories(); err != nil {
		return err
	}
	networkNamespace, err := connectNetwork(request.Network, logger)
	if err != nil {
		return err
	}
	if err := writeBundle(request, networkNamespace); err != nil {
		return err
	}
	console, err := os.OpenFile(request.ConsolePath, consoleOpenFlags, 0)
	if err != nil {
		return fmt.Errorf("open the guest console: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, console.Close()) }()
	running, err := startRuntime(ctx, request, console)
	if err != nil {
		return err
	}
	serving, err := serve(ctx, request.GuestSocket, running, logger)
	if err != nil {
		return errors.Join(err, running.stop())
	}
	err = running.wait(request, console)
	return errors.Join(err, serving.close(ctx))
}

func mountPrivateDirectories() error {
	if err := unix.Mount("", "/", "", unix.MS_REC|unix.MS_PRIVATE, ""); err != nil {
		return fmt.Errorf("make the sandbox mounts private: %w", err)
	}
	for _, mount := range []struct {
		target     string
		filesystem string
		options    string
		flags      uintptr
	}{
		{target: runDirectory, filesystem: temporaryFilesystem, options: privateMountOptions, flags: privateMountFlags},
		{target: temporaryDirectory, filesystem: temporaryFilesystem, options: scratchMountOptions, flags: scratchMountFlags},
		{target: cgroupDirectory, filesystem: cgroupFilesystem, flags: privateMountFlags | unix.MS_RDONLY},
	} {
		if err := unix.Mount(mount.filesystem, mount.target, mount.filesystem, mount.flags, mount.options); err != nil {
			return fmt.Errorf("mount %s: %w", mount.target, err)
		}
	}
	return nil
}

type runningSandbox struct {
	command  *exec.Cmd
	requests chan os.Signal
}

func startRuntime(ctx context.Context, request sandboxRequest, console *os.File) (*runningSandbox, error) {
	command := exec.CommandContext(ctx, request.Runtime, runtimeArguments(request)...)
	command.Env = []string{}
	command.Dir = "/"
	command.Stdout, command.Stderr = console, console
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	running := &runningSandbox{command: command, requests: make(chan os.Signal, 1)}
	signal.Notify(running.requests, unix.SIGTERM, unix.SIGINT)
	if err := command.Start(); err != nil {
		return nil, fmt.Errorf("start gVisor: %w", err)
	}
	return running, nil
}

func (running *runningSandbox) stop() error {
	if err := running.command.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
		return fmt.Errorf("stop gVisor: %w", err)
	}
	return nil
}

func (running *runningSandbox) requestStop() {
	select {
	case running.requests <- unix.SIGTERM:
	default:
	}
}

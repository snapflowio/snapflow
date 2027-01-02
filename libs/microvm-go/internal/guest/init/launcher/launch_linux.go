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
	"fmt"
	"io"
	"os"
	"os/exec"
	"syscall"

	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"golang.org/x/sys/unix"
)

type Launch struct {
	Spec       ContainerSpec
	Namespaces uintptr
	Network    *network.Container
	Cgroup     cgroup.Group
	Stdin      io.Reader
	Stdout     io.Writer
	Stderr     io.Writer
}

func (launch Launch) Start(children *process.Reaper) (*exec.Cmd, error) {
	ready, signal, err := os.Pipe()
	if err != nil {
		return nil, fmt.Errorf("create the readiness pipe of container %q: %w", launch.Spec.Name, err)
	}
	command := &exec.Cmd{
		Path:       SelfExecutablePath,
		Args:       []string{containerInitArgument},
		Stdin:      launch.Stdin,
		Stdout:     launch.Stdout,
		Stderr:     launch.Stderr,
		ExtraFiles: []*os.File{signal},
		WaitDelay:  logging.WorkloadOutputDrainDelay,
		SysProcAttr: &syscall.SysProcAttr{
			Cloneflags: launch.Namespaces,
			Setsid:     launch.Spec.Launch.Terminal,
			Setctty:    launch.Spec.Launch.Terminal,
		},
	}
	startErr := launch.Network.Run(func() error { return startWithSpec(children, command, launch.Cgroup, launch.Spec) })
	if err := errors.Join(startErr, signal.Close()); err != nil {
		return nil, errors.Join(fmt.Errorf("start container %q: %w", launch.Spec.Name, err), ready.Close())
	}
	_, waitErr := io.Copy(io.Discard, ready)
	if err := errors.Join(waitErr, ready.Close()); err != nil {
		return nil, errors.Join(fmt.Errorf("wait for container %q to enter its root: %w", launch.Spec.Name, err), command.Process.Kill())
	}
	return command, nil
}

const NamespaceFlags = unix.CLONE_NEWNS | unix.CLONE_NEWPID | unix.CLONE_NEWUTS | unix.CLONE_NEWIPC

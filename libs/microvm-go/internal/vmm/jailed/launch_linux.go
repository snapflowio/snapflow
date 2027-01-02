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

package jailed

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/jail/scopes"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
	"golang.org/x/sys/unix"
)

const (
	logDirectoryMode = 0o700
	logFileMode      = 0o600
)

type Request struct {
	Name       string
	Config     vmm.Config
	Jail       jail.Spec
	Tasks      uint64
	OwnKernel  bool
	Initialize func() error
}

func Launch(ctx context.Context, request Request) (vmm.Process, error) {
	config := request.Config
	if err := prepare(ctx, request); err != nil {
		return vmm.Process{}, err
	}
	logFile, err := os.OpenFile(config.VMMLogPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, logFileMode)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("open %s log: %w", request.Name, err)
	}
	defer logFile.Close()
	apiSocket, err := bindAPISocket(config.SocketPath)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("bind %s API socket: %w", request.Name, err)
	}
	command, err := start(ctx, request, logFile, apiSocket)
	closeErr := apiSocket.Close()
	if err != nil {
		return vmm.Process{}, vmm.WithLogTail(errors.Join(
			fmt.Errorf("start %s: %w", request.Name, err),
			closeErr,
			fileio.Remove(config.SocketPath, request.Name+" API socket"),
		), config.VMMLogPath)
	}
	process, err := vmm.Supervise(command, request.Name, config.Logger)
	if err == nil {
		err = closeErr
	}
	if err == nil {
		err = request.Initialize()
	}
	if err != nil {
		return vmm.Process{}, vmm.WithLogTail(process.Abort(request.Name, err), config.VMMLogPath)
	}
	return process, nil
}

func start(ctx context.Context, request Request, output, apiSocket *os.File) (*exec.Cmd, error) {
	config := request.Config
	command, err := jail.Command(ctx, request.Jail, output)
	if err != nil {
		return nil, err
	}
	launch, err := jail.Start(command, request.Jail, apiSocket)
	if err != nil {
		return nil, err
	}
	if err := scopes.Place(ctx, config.ID, command.Process.Pid, limits(request), config.Logger); err != nil {
		return nil, errors.Join(err, launch.Abandon(), kill(command), command.Wait())
	}
	if err := launch.Exec(ctx, config.Logger); err != nil {
		return nil, errors.Join(err, kill(command), command.Wait())
	}
	return command, nil
}

func limits(request Request) scopes.Limits {
	config := request.Config
	result := diskLimits(config)
	result.CPUs = config.VCPUs
	result.OfferedCPUs = config.OfferedVCPUs
	result.Share = config.CPUShare
	result.MemoryBytes = uint64(config.MemoryBytes + admission.VMMemoryOverhead(config.MemoryBytes))
	if request.OwnKernel {
		result.MemoryThrottleBytes = result.MemoryBytes
		result.MemoryBytes += vmm.PageCacheHeadroomBytes
	}
	result.Tasks = request.Tasks
	if config.Background {
		result.CPUWeight = vmm.BackgroundCPUWeight
	}
	return result
}

func diskLimits(config vmm.Config) scopes.Limits {
	paths := []string{config.Jail.Root}
	for _, disk := range config.Disks {
		paths = append(paths, disk.Path)
	}
	return scopes.Limits{
		DiskPaths:               paths,
		DiskBytesPerSecond:      config.DiskBytesPerSecond(),
		DiskOperationsPerSecond: config.DiskOperationsPerSecond(),
	}
}

func LiftDiskWriteLimits(ctx context.Context, id string) error {
	return scopes.SetDiskWriteLimits(ctx, id, scopes.Limits{})
}

func RestoreDiskWriteLimits(ctx context.Context, config vmm.Config) error {
	return scopes.SetDiskWriteLimits(ctx, config.ID, diskLimits(config))
}

func kill(command *exec.Cmd) error {
	if err := command.Process.Kill(); err != nil && !errors.Is(err, os.ErrProcessDone) {
		return err
	}
	return nil
}

func bindAPISocket(path string) (*os.File, error) {
	descriptor, err := unix.Socket(unix.AF_UNIX, unix.SOCK_STREAM|unix.SOCK_CLOEXEC, 0)
	if err != nil {
		return nil, fmt.Errorf("create socket: %w", err)
	}
	if err := unix.Bind(descriptor, &unix.SockaddrUnix{Name: path}); err != nil {
		return nil, errors.Join(fmt.Errorf("bind %s: %w", path, err), unix.Close(descriptor))
	}
	return os.NewFile(uintptr(descriptor), path), nil
}

func prepare(ctx context.Context, request Request) error {
	config := request.Config
	if request.Jail.Executable == "" {
		return fmt.Errorf("%s binary path is required", request.Name)
	}
	if config.Logger == nil {
		return fmt.Errorf("%s logger is required", request.Name)
	}
	if err := vmsocket.ValidateUnixPath(config.SocketPath); err != nil {
		return fmt.Errorf("validate %s API socket: %w", request.Name, err)
	}
	if vmm.IsSocketInUse(ctx, config.SocketPath) {
		return fmt.Errorf("%s socket already in use: %s", request.Name, config.SocketPath)
	}
	if err := fileio.Remove(config.SocketPath, "stale "+request.Name+" socket"); err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(config.VMMLogPath), logDirectoryMode); err != nil {
		return fmt.Errorf("create %s log directory: %w", request.Name, err)
	}
	return nil
}

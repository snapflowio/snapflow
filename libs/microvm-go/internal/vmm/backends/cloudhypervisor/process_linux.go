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

package cloudhypervisor

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
	"golang.org/x/sys/unix"
)

const (
	vmmLogDirMode     = 0o700
	vmmLogFileMode    = 0o600
	apiSocketFDPrefix = "fd="
)

func apiSocketArgument() string {
	return apiSocketFDPrefix + strconv.Itoa(jail.APISocketFileDescriptor)
}

type launchSpec struct {
	Name       string
	Arguments  []string
	ReadOnly   []string
	Sysfs      bool
	Initialize func() error
}

func launch(ctx context.Context, cfg vmm.Config, spec launchSpec) (vmm.Process, error) {
	if err := prepareVMMLaunch(ctx, cfg, spec); err != nil {
		return vmm.Process{}, err
	}
	logFile, err := os.OpenFile(cfg.VMMLogPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, vmmLogFileMode)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("open %s log: %w", spec.Name, err)
	}
	defer logFile.Close()
	apiSocket, err := bindAPISocket(cfg.SocketPath)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("bind %s API socket: %w", spec.Name, err)
	}
	command, err := startJailed(ctx, cfg, spec, logFile, apiSocket)
	closeErr := apiSocket.Close()
	if err != nil {
		return vmm.Process{}, vmm.WithLogTail(errors.Join(
			fmt.Errorf("start %s: %w", spec.Name, err),
			closeErr,
			fileio.Remove(cfg.SocketPath, spec.Name+" API socket"),
		), cfg.VMMLogPath)
	}
	process, err := vmm.Supervise(command, spec.Name, cfg.Logger)
	if err == nil {
		err = closeErr
	}
	if err == nil {
		err = spec.Initialize()
	}
	if err != nil {
		return vmm.Process{}, vmm.WithLogTail(process.Abort(spec.Name, err), cfg.VMMLogPath)
	}
	return process, nil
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

func prepareVMMLaunch(ctx context.Context, cfg vmm.Config, spec launchSpec) error {
	if cfg.Binary == "" {
		return fmt.Errorf("%s binary path is required", spec.Name)
	}
	if cfg.Logger == nil {
		return fmt.Errorf("%s logger is required", spec.Name)
	}
	if err := vmsocket.ValidateUnixPath(cfg.SocketPath); err != nil {
		return fmt.Errorf("validate %s API socket: %w", spec.Name, err)
	}
	if vmm.IsSocketInUse(ctx, cfg.SocketPath) {
		return fmt.Errorf("%s socket already in use: %s", spec.Name, cfg.SocketPath)
	}
	if err := fileio.Remove(cfg.SocketPath, "stale "+spec.Name+" socket"); err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(cfg.VMMLogPath), vmmLogDirMode); err != nil {
		return fmt.Errorf("create %s log directory: %w", spec.Name, err)
	}
	return nil
}

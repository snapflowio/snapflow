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

//go:build windows

package hcsvmm

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"syscall"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"golang.org/x/sys/windows"
)

const (
	hostName      = "snapflow-vmm"
	logFileMode   = 0o600
	logFileFlags  = os.O_CREATE | os.O_WRONLY | os.O_APPEND
	creationFlags = windows.CREATE_NEW_PROCESS_GROUP | windows.DETACHED_PROCESS
)

func launch(ctx context.Context, config vmm.Config) (_ vmm.Process, returnErr error) {
	if config.Logger == nil {
		return vmm.Process{}, fmt.Errorf("%s logger is required", hostName)
	}
	if err := admission.RequireFreeMemory(uint64(config.MemoryBytes)); err != nil {
		return vmm.Process{}, err
	}
	if err := prepareSockets(ctx, config); err != nil {
		return vmm.Process{}, err
	}
	if err := os.MkdirAll(filepath.Dir(config.VMMLogPath), fileio.PrivateDirectory); err != nil {
		return vmm.Process{}, fmt.Errorf("create %s log directory: %w", hostName, err)
	}
	output, err := os.OpenFile(config.VMMLogPath, logFileFlags, logFileMode)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("open %s log: %w", hostName, err)
	}
	defer func() { returnErr = errors.Join(returnErr, output.Close()) }()
	encoded, err := json.Marshal(newRequest(config))
	if err != nil {
		return vmm.Process{}, fmt.Errorf("encode the %s request: %w", hostName, err)
	}
	channel, err := openChannel()
	if err != nil {
		return vmm.Process{}, err
	}
	defer func() { returnErr = errors.Join(returnErr, channel.close()) }()
	command := &exec.Cmd{
		Path:        config.Binary,
		Args:        []string{hostName},
		Stdin:       channel.requestReader,
		Stdout:      channel.responseWriter,
		Stderr:      output,
		SysProcAttr: &syscall.SysProcAttr{CreationFlags: creationFlags, HideWindow: true},
	}
	if err := command.Start(); err != nil {
		return vmm.Process{}, fmt.Errorf("start %s: %w", hostName, err)
	}
	process, err := vmm.Supervise(command, hostName, config.Logger)
	if err == nil {
		err = channel.exchange(ctx, encoded)
	}
	if err != nil {
		return vmm.Process{}, vmm.WithLogTail(process.Abort(hostName, err), config.VMMLogPath)
	}
	return process, nil
}

func prepareSockets(ctx context.Context, config vmm.Config) error {
	for _, socket := range []string{config.SocketPath, config.VsockSocket} {
		if err := vmm.RemoveStaleSocket(ctx, socket, config.ID); err != nil {
			return fmt.Errorf("prepare %s: %w", hostName, err)
		}
	}
	return nil
}

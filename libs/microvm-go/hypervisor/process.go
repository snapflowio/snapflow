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

package hypervisor

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/jail"
	"golang.org/x/sys/unix"
)

const (
	unixSocketPathMax  = 107
	vmmLogDirMode      = 0o700
	vmmLogFileMode     = 0o600
	vmmLogTailBytes    = 4096
	socketProbeTimeout = 100 * time.Millisecond
	apiSocketArgument  = "fd="
)

func APISocketArgument() string {
	return apiSocketArgument + strconv.Itoa(jail.APISocketFileDescriptor)
}

type LaunchSpec struct {
	Name       string
	Arguments  []string
	ReadOnly   []string
	Sysfs      bool
	Initialize func() error
}

func ValidateUnixSocketPath(path string) error {
	if length := len(path); length > unixSocketPathMax {
		return fmt.Errorf("unix socket path is %d bytes; at most %d are supported: %s (use a shorter microVM data directory)", length, unixSocketPathMax, path)
	}
	return nil
}

func LaunchVMM(ctx context.Context, cfg VM, spec LaunchSpec) (Process, error) {
	if err := prepareVMMLaunch(ctx, cfg, spec); err != nil {
		return Process{}, err
	}
	logFile, err := os.OpenFile(cfg.VMMLogPath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, vmmLogFileMode)
	if err != nil {
		return Process{}, fmt.Errorf("open %s log: %w", spec.Name, err)
	}
	defer logFile.Close()
	apiSocket, err := bindAPISocket(cfg.SocketPath)
	if err != nil {
		return Process{}, fmt.Errorf("bind %s API socket: %w", spec.Name, err)
	}
	command, err := startJailed(ctx, cfg, spec, logFile, apiSocket)
	closeErr := apiSocket.Close()
	if err != nil {
		return Process{}, WithLogTail(errors.Join(
			fmt.Errorf("start %s: %w", spec.Name, err),
			closeErr,
			resourcecleanup.Remove(cfg.SocketPath, spec.Name+" API socket"),
		), cfg.VMMLogPath)
	}
	process, err := IdentifyProcess(command.Process.Pid)
	exited := make(chan struct{})
	exit := &processExit{}
	go func() {
		exit.err = command.Wait()
		close(exited)
		logVMMExit(spec.Name, exit.err)
	}()
	if err == nil {
		err = closeErr
	}
	if err == nil {
		err = spec.Initialize()
	}
	if err != nil {
		err = abortVMMLaunch(command.Process.Pid, spec.Name, err, exited)
		if exit.err != nil {
			err = fmt.Errorf("%w: %w", err, exit.err)
		}
		return Process{}, WithLogTail(err, cfg.VMMLogPath)
	}
	process.exited = exited
	process.exit = exit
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

func prepareVMMLaunch(ctx context.Context, cfg VM, spec LaunchSpec) error {
	if cfg.HypervisorBin == "" {
		return fmt.Errorf("%s binary path is required", spec.Name)
	}
	if err := ValidateUnixSocketPath(cfg.SocketPath); err != nil {
		return fmt.Errorf("validate %s API socket: %w", spec.Name, err)
	}
	if IsSocketInUse(ctx, cfg.SocketPath) {
		return fmt.Errorf("%s socket already in use: %s", spec.Name, cfg.SocketPath)
	}
	if err := resourcecleanup.Remove(cfg.SocketPath, "stale "+spec.Name+" socket"); err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(cfg.VMMLogPath), vmmLogDirMode); err != nil {
		return fmt.Errorf("create %s log directory: %w", spec.Name, err)
	}
	return nil
}

func abortVMMLaunch(pid int, name string, cause error, exited <-chan struct{}) error {
	if signalErr := signalProcessGroup(pid, syscall.SIGKILL); signalErr != nil &&
		!errors.Is(signalErr, syscall.ESRCH) {
		cause = errors.Join(cause, fmt.Errorf("terminate failed %s process group: %w", name, signalErr))
	}
	<-exited
	return cause
}

func logVMMExit(name string, waitErr error) {
	if waitErr == nil {
		return
	}
	var exitErr *exec.ExitError
	if errors.As(waitErr, &exitErr) {
		if status, ok := exitErr.Sys().(syscall.WaitStatus); ok && status.Signaled() &&
			(status.Signal() == syscall.SIGTERM || status.Signal() == syscall.SIGKILL) {
			slog.Debug("VMM process stopped", "name", name, "error", waitErr)
			return
		}
	}
	slog.Warn("VMM process exited with an error", "name", name, "error", waitErr)
}

func WithLogTail(err error, path string) error {
	file, readErr := os.Open(path)
	if readErr != nil {
		return err
	}
	defer file.Close()
	info, readErr := file.Stat()
	if readErr != nil {
		return err
	}
	start := max(0, info.Size()-vmmLogTailBytes)
	data, readErr := io.ReadAll(io.NewSectionReader(file, start, info.Size()-start))
	if readErr != nil || len(data) == 0 {
		return err
	}
	return fmt.Errorf("%w; vmm.log: %s", err, string(data))
}

func IsSocketInUse(ctx context.Context, path string) bool {
	probeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), socketProbeTimeout)
	defer cancel()
	return socketAcceptsConnections(probeCtx, path)
}

func socketAcceptsConnections(ctx context.Context, path string) bool {
	connection, err := (&net.Dialer{}).DialContext(ctx, "unix", path)
	if err != nil {
		return false
	}
	return connection.Close() == nil
}

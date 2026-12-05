// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package jail

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/internal/jailidentity"
	"github.com/vishvananda/netns"
)

const (
	initArgument   = "snapflow-jail-init"
	selfExecPath   = "/proc/self/exe"
	rootDirMode    = 0o700
	readableBits   = 0o004
	executableBits = 0o001
	ownerExecBit   = 0o100
	cloneFlags     = syscall.CLONE_NEWNS | syscall.CLONE_NEWPID | syscall.CLONE_NEWIPC | syscall.CLONE_NEWUTS
)

func Command(ctx context.Context, spec Spec, output *os.File) (*exec.Cmd, error) {
	if err := spec.Validate(); err != nil {
		return nil, err
	}
	if err := prepareHostPaths(spec); err != nil {
		return nil, err
	}
	command := exec.CommandContext(context.WithoutCancel(ctx), selfExecPath)
	command.Args = []string{initArgument}
	command.Env = []string{}
	command.Stdout = output
	command.Stderr = output
	command.SysProcAttr = &syscall.SysProcAttr{Setpgid: true, Cloneflags: cloneFlags}
	return command, nil
}

type Launch struct {
	spec       Spec
	specWriter *os.File
	execSync   *os.File
}

func Start(command *exec.Cmd, spec Spec, apiSocket *os.File) (*Launch, error) {
	if apiSocket == nil {
		return nil, fmt.Errorf("%w: a bound API socket is required", ErrInvalidSpec)
	}
	specReader, specWriter, err := os.Pipe()
	if err != nil {
		return nil, fmt.Errorf("create jail spec pipe: %w", err)
	}
	syncReader, syncWriter, err := os.Pipe()
	if err != nil {
		return nil, errors.Join(fmt.Errorf("create jail exec pipe: %w", err), specReader.Close(), specWriter.Close())
	}
	command.ExtraFiles = []*os.File{specReader, apiSocket, syncWriter}
	startErr := startInNamespace(command, spec.NetworkNamespace)
	closeErr := errors.Join(specReader.Close(), syncWriter.Close())
	if startErr != nil {
		return nil, errors.Join(startErr, closeErr, specWriter.Close(), syncReader.Close())
	}
	launch := &Launch{spec: spec, specWriter: specWriter, execSync: syncReader}
	if closeErr != nil {
		return nil, errors.Join(closeErr, launch.Abandon())
	}
	return launch, nil
}

func (launch *Launch) Exec(ctx context.Context) (returnErr error) {
	defer func() {
		returnErr = errors.Join(returnErr, launch.execSync.Close())
	}()
	payload, err := json.Marshal(launch.spec)
	if err != nil {
		return errors.Join(fmt.Errorf("encode jail spec: %w", err), launch.specWriter.Close())
	}
	_, writeErr := launch.specWriter.Write(payload)
	if err := errors.Join(writeErr, launch.specWriter.Close()); err != nil {
		return fmt.Errorf("send jail spec: %w", err)
	}
	stop := context.AfterFunc(ctx, func() {
		if err := launch.execSync.SetReadDeadline(time.Now()); err != nil {
			slog.Warn("could not interrupt the wait for the jailed VMM", "jail_id", launch.spec.ID, "error", err)
		}
	})
	defer stop()
	failure, err := io.ReadAll(launch.execSync)
	if err != nil {
		return fmt.Errorf("wait for the jailed VMM to start: %w", errors.Join(err, context.Cause(ctx)))
	}
	if len(failure) > 0 {
		return fmt.Errorf("start jailed VMM: %s", strings.TrimSpace(string(failure)))
	}
	return nil
}

func (launch *Launch) Abandon() error {
	return errors.Join(launch.specWriter.Close(), launch.execSync.Close())
}

func startInNamespace(command *exec.Cmd, namespacePath string) error {
	if namespacePath == "" {
		command.SysProcAttr.Cloneflags |= syscall.CLONE_NEWNET
		return command.Start()
	}
	runtime.LockOSThread()
	origin, err := netns.Get()
	if err != nil {
		runtime.UnlockOSThread()
		return fmt.Errorf("read current network namespace: %w", err)
	}
	defer origin.Close()
	target, err := netns.GetFromPath(namespacePath)
	if err != nil {
		runtime.UnlockOSThread()
		return fmt.Errorf("open network namespace %s: %w", namespacePath, err)
	}
	defer target.Close()
	if err := netns.Set(target); err != nil {
		runtime.UnlockOSThread()
		return fmt.Errorf("join network namespace %s: %w", namespacePath, err)
	}
	startErr := command.Start()
	if err := netns.Set(origin); err != nil {
		return errors.Join(startErr, fmt.Errorf("return to the original network namespace: %w", err))
	}
	runtime.UnlockOSThread()
	return startErr
}

func prepareHostPaths(spec Spec) error {
	if err := os.MkdirAll(spec.Root, rootDirMode); err != nil {
		return fmt.Errorf("create jail root: %w", err)
	}
	for _, path := range spec.Writable {
		if err := jailidentity.GrantTree(path, spec.UID, spec.GID); err != nil {
			return fmt.Errorf("give jailed VMM %s: %w", path, err)
		}
	}
	for _, path := range append([]string{spec.Executable}, spec.ReadOnly...) {
		if err := ensureReadable(path); err != nil {
			return err
		}
	}
	for _, path := range spec.Devices {
		info, err := os.Stat(path)
		if err != nil {
			return fmt.Errorf("inspect jail device %s: %w", path, err)
		}
		if info.Mode()&fs.ModeCharDevice == 0 {
			return fmt.Errorf("%w: %s is not a character device", ErrInvalidSpec, path)
		}
	}
	return nil
}

func ensureReadable(path string) error {
	info, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("inspect jail path %s: %w", path, err)
	}
	mode := info.Mode().Perm() | readableBits
	if info.IsDir() || info.Mode().Perm()&ownerExecBit != 0 {
		mode |= executableBits
	}
	if mode == info.Mode().Perm() {
		return nil
	}
	if err := os.Chmod(path, mode); err != nil {
		return fmt.Errorf("make %s readable to jailed VMMs: %w", path, err)
	}
	return nil
}

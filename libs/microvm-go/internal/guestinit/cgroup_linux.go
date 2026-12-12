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

package guestinit

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"

	"github.com/fsnotify/fsnotify"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	cgroupRoot               = "/sys/fs/cgroup"
	cgroupControllersFile    = "cgroup.controllers"
	cgroupProcsFile          = "cgroup.procs"
	cgroupKillFile           = "cgroup.kill"
	cgroupEventsFile         = "cgroup.events"
	cgroupSubtreeControlFile = "cgroup.subtree_control"
	cgroupMemoryEventsFile   = "memory.events"
	cgroupMemoryController   = "+memory"
	cgroupPopulatedField     = "populated"
	cgroupOOMKillField       = "oom_kill"
	cgroupKillRequest        = "1"
	cgroupPopulatedValue     = "1"
	cgroupWriteMode          = 0o644
)

type cgroup string

const (
	workloadCgroup    = cgroup(guest.WorkloadCgroupPath)
	userSessionCgroup = cgroup(guest.UserSessionCgroupPath)
)

func setupCgroups() error {
	if err := os.MkdirAll(cgroupRoot, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create cgroup root: %w", err)
	}
	if _, err := os.Stat(filepath.Join(cgroupRoot, cgroupControllersFile)); errors.Is(err, os.ErrNotExist) {
		if err := mountOnce("none", cgroupRoot, "cgroup2", ""); err != nil {
			return fmt.Errorf("mount cgroup v2: %w", err)
		}
	} else if err != nil {
		return fmt.Errorf("inspect cgroup v2 mount: %w", err)
	}
	if err := os.WriteFile(filepath.Join(cgroupRoot, cgroupSubtreeControlFile), []byte(cgroupMemoryController), cgroupWriteMode); err != nil {
		Log("memory accounting is unavailable; OOM kills cannot be attributed to the workload: %v", err)
	}
	for _, group := range []cgroup{workloadCgroup, userSessionCgroup} {
		if err := os.Mkdir(string(group), fileio.SharedDirectory); err != nil && !errors.Is(err, os.ErrExist) {
			return fmt.Errorf("create cgroup %s: %w", group, err)
		}
	}
	return nil
}

func (group cgroup) open() (*os.File, error) {
	directory, err := os.Open(string(group))
	if err != nil {
		return nil, fmt.Errorf("open cgroup %s: %w", group, err)
	}
	return directory, nil
}

func (group cgroup) signal(signal syscall.Signal) error {
	return filepath.WalkDir(string(group), func(path string, entry fs.DirEntry, err error) error {
		if errors.Is(err, fs.ErrNotExist) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("walk cgroup %s: %w", path, err)
		}
		if !entry.IsDir() {
			return nil
		}
		return signalCgroupProcesses(path, signal)
	})
}

func signalCgroupProcesses(path string, signal syscall.Signal) error {
	data, err := os.ReadFile(filepath.Join(path, cgroupProcsFile))
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("read processes of cgroup %s: %w", path, err)
	}
	var signalErr error
	for _, field := range strings.Fields(string(data)) {
		pid, err := strconv.Atoi(field)
		if err != nil {
			return fmt.Errorf("parse process of cgroup %s: %w", path, err)
		}
		if err := syscall.Kill(pid, signal); err != nil && !errors.Is(err, syscall.ESRCH) {
			signalErr = errors.Join(signalErr, fmt.Errorf("signal process %d: %w", pid, err))
		}
	}
	return signalErr
}

func (group cgroup) kill() error {
	if err := os.WriteFile(filepath.Join(string(group), cgroupKillFile), []byte(cgroupKillRequest), cgroupWriteMode); err != nil {
		return fmt.Errorf("kill cgroup %s: %w", group, err)
	}
	return nil
}

func (group cgroup) populated() (bool, error) {
	value, err := group.field(cgroupEventsFile, cgroupPopulatedField)
	if err != nil {
		return false, err
	}
	return value == cgroupPopulatedValue, nil
}

func (group cgroup) oomKills() (uint64, error) {
	value, err := group.field(cgroupMemoryEventsFile, cgroupOOMKillField)
	if err != nil {
		return 0, err
	}
	count, err := strconv.ParseUint(value, 10, 64)
	if err != nil {
		return 0, fmt.Errorf("parse %s of cgroup %s: %w", cgroupOOMKillField, group, err)
	}
	return count, nil
}

func (group cgroup) field(file, name string) (string, error) {
	path := filepath.Join(string(group), file)
	data, err := os.ReadFile(path)
	if err != nil {
		return "", fmt.Errorf("read %s: %w", path, err)
	}
	for line := range strings.Lines(string(data)) {
		key, value, found := strings.Cut(strings.TrimSpace(line), " ")
		if found && key == name {
			return value, nil
		}
	}
	return "", fmt.Errorf("%s has no %s field", path, name)
}

func (group cgroup) waitEmpty(ctx context.Context) (returnErr error) {
	watcher, err := fsnotify.NewWatcher()
	if err != nil {
		return fmt.Errorf("watch cgroup %s: %w", group, err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, watcher.Close())
	}()
	if err := watcher.Add(filepath.Join(string(group), cgroupEventsFile)); err != nil {
		return fmt.Errorf("watch cgroup %s events: %w", group, err)
	}
	for {
		populated, err := group.populated()
		if err != nil || !populated {
			return err
		}
		if err := group.awaitEvent(ctx, watcher); err != nil {
			return err
		}
	}
}

func (group cgroup) awaitEvent(ctx context.Context, watcher *fsnotify.Watcher) error {
	select {
	case <-ctx.Done():
		return context.Cause(ctx)
	case _, open := <-watcher.Events:
		if !open {
			return fmt.Errorf("cgroup %s event watch closed", group)
		}
		return nil
	case err, open := <-watcher.Errors:
		if !open {
			return fmt.Errorf("cgroup %s event watch closed", group)
		}
		if errors.Is(err, fsnotify.ErrEventOverflow) {
			return nil
		}
		return fmt.Errorf("watch cgroup %s events: %w", group, err)
	}
}

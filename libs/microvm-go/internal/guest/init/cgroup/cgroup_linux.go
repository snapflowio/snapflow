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

package cgroup

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"

	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
)

const (
	Root                     = "/sys/fs/cgroup"
	cgroupControllersFile    = "cgroup.controllers"
	cgroupKillFile           = "cgroup.kill"
	cgroupSubtreeControlFile = "cgroup.subtree_control"
	cgroupMemoryEventsFile   = "memory.events"
	cgroupPidsMaximumFile    = "pids.max"
	podCgroupPath            = "/sys/fs/cgroup/pod"
	DockerPath               = "/sys/fs/cgroup/docker"
	DockerEnginePath         = "/sys/fs/cgroup/docker/engine"
	runCgroupPattern         = "snapflow-run-*"
	runInitCgroupName        = "init"
	cgroupOOMKillField       = "oom_kill"
	cgroupKillRequest        = "1"
	cgroupWriteMode          = 0o644
)

type Group string

func podControllers() []string {
	return []string{"+cpu", "+io", "+pids", "+memory"}
}

func ForContainer(name string) Group {
	return Group(filepath.Join(podCgroupPath, name))
}

func Setup(platform guestconfig.Platform) error {
	if err := os.MkdirAll(Root, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create cgroup root: %w", err)
	}
	if _, err := os.Stat(filepath.Join(Root, cgroupControllersFile)); errors.Is(err, os.ErrNotExist) {
		if err := mounts.MountOnce("none", Root, "cgroup2", ""); err != nil {
			return fmt.Errorf("mount cgroup v2: %w", err)
		}
	} else if err != nil {
		return fmt.Errorf("inspect cgroup v2 mount: %w", err)
	}
	EnableControllers(Root)
	if err := Group(podCgroupPath).Create(); err != nil {
		return err
	}
	EnableControllers(podCgroupPath)
	if !platform.HostProvided {
		return nil
	}
	return limitProvidedTasks()
}

func limitProvidedTasks() error {
	limit := strconv.Itoa(guestconfig.ProvidedTaskLimit)
	if err := os.WriteFile(filepath.Join(podCgroupPath, cgroupPidsMaximumFile), []byte(limit), cgroupWriteMode); err != nil {
		return fmt.Errorf("limit the tasks of the pod: %w", err)
	}
	return nil
}

func EnableControllers(path string) {
	for _, controller := range podControllers() {
		if err := os.WriteFile(filepath.Join(path, cgroupSubtreeControlFile), []byte(controller), cgroupWriteMode); err != nil {
			logging.Log("cgroup controller %s is unavailable below %s: %v", controller, path, err)
		}
	}
}

func (group Group) Create() error {
	if err := os.Mkdir(string(group), fileio.SharedDirectory); err != nil && !errors.Is(err, os.ErrExist) {
		return fmt.Errorf("create cgroup %s: %w", group, err)
	}
	return nil
}

func (group Group) CreateRun() (run, init Group, err error) {
	run, err = group.CreateTemporary(runCgroupPattern)
	if err != nil {
		return "", "", err
	}
	EnableControllers(string(run))
	init = Group(filepath.Join(string(run), runInitCgroupName))
	if err := init.Create(); err != nil {
		return "", "", errors.Join(err, run.remove())
	}
	return run, init, nil
}

func (group Group) remove() error {
	entries, err := os.ReadDir(string(group))
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("list cgroup %s: %w", group, err)
	}
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		if err := Group(filepath.Join(string(group), entry.Name())).remove(); err != nil {
			return err
		}
	}
	return fileio.Remove(string(group), "cgroup "+string(group))
}

func (group Group) Open() (*os.File, error) {
	directory, err := os.Open(string(group))
	if err != nil {
		return nil, fmt.Errorf("open cgroup %s: %w", group, err)
	}
	return directory, nil
}

func (group Group) Kill() error {
	if err := os.WriteFile(filepath.Join(string(group), cgroupKillFile), []byte(cgroupKillRequest), cgroupWriteMode); err != nil {
		return fmt.Errorf("kill cgroup %s: %w", group, err)
	}
	return nil
}

func (group Group) OOMKills() (uint64, error) {
	return group.counterField(cgroupMemoryEventsFile, cgroupOOMKillField)
}

func (group Group) field(file, name string) (string, error) {
	data, err := group.read(file)
	if err != nil {
		return "", err
	}
	for line := range strings.Lines(data) {
		key, value, found := strings.Cut(strings.TrimSpace(line), " ")
		if found && key == name {
			return value, nil
		}
	}
	return "", fmt.Errorf("%s has no %s field", filepath.Join(string(group), file), name)
}

func (group Group) CreateTemporary(pattern string) (Group, error) {
	directory, err := os.MkdirTemp(string(group), pattern)
	if err != nil {
		return "", fmt.Errorf("create a cgroup below %s: %w", group, err)
	}
	return Group(directory), nil
}

func (group Group) RemoveEmptied() error {
	deadline := time.Now().Add(execCgroupRemovalWindow)
	for {
		err := group.remove()
		if err == nil || !errors.Is(err, syscall.EBUSY) || time.Now().After(deadline) {
			return err
		}
		time.Sleep(execCgroupRemovalPoll)
	}
}

const execCgroupRemovalWindow = 5 * time.Second

const execCgroupRemovalPoll = 10 * time.Millisecond

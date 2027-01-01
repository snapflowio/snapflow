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
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

const (
	cgroupRoot               = "/sys/fs/cgroup"
	cgroupControllersFile    = "cgroup.controllers"
	cgroupKillFile           = "cgroup.kill"
	cgroupSubtreeControlFile = "cgroup.subtree_control"
	cgroupMemoryEventsFile   = "memory.events"
	cgroupPidsMaximumFile    = "pids.max"
	podCgroupPath            = "/sys/fs/cgroup/pod"
	dockerCgroupPath         = "/sys/fs/cgroup/docker"
	dockerEngineCgroupPath   = "/sys/fs/cgroup/docker/engine"
	runCgroupPattern         = "snapflow-run-*"
	runInitCgroupName        = "init"
	cgroupOOMKillField       = "oom_kill"
	cgroupKillRequest        = "1"
	cgroupWriteMode          = 0o644
)

type cgroup string

func podControllers() []string {
	return []string{"+cpu", "+io", "+pids", "+memory"}
}

func containerCgroup(name string) cgroup {
	return cgroup(filepath.Join(podCgroupPath, name))
}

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
	enableControllers(cgroupRoot)
	if err := cgroup(podCgroupPath).create(); err != nil {
		return err
	}
	enableControllers(podCgroupPath)
	return limitProvidedTasks()
}

func limitProvidedTasks() error {
	provided, err := guestconfig.HostProvided()
	if err != nil || !provided {
		return err
	}
	limit := strconv.Itoa(guestconfig.ProvidedTaskLimit)
	if err := os.WriteFile(filepath.Join(podCgroupPath, cgroupPidsMaximumFile), []byte(limit), cgroupWriteMode); err != nil {
		return fmt.Errorf("limit the tasks of the pod: %w", err)
	}
	return nil
}

func enableControllers(path string) {
	for _, controller := range podControllers() {
		if err := os.WriteFile(filepath.Join(path, cgroupSubtreeControlFile), []byte(controller), cgroupWriteMode); err != nil {
			logging.Log("cgroup controller %s is unavailable below %s: %v", controller, path, err)
		}
	}
}

func (group cgroup) create() error {
	if err := os.Mkdir(string(group), fileio.SharedDirectory); err != nil && !errors.Is(err, os.ErrExist) {
		return fmt.Errorf("create cgroup %s: %w", group, err)
	}
	return nil
}

func (group cgroup) createRun() (run, init cgroup, err error) {
	run, err = group.createTemporary(runCgroupPattern)
	if err != nil {
		return "", "", err
	}
	enableControllers(string(run))
	init = cgroup(filepath.Join(string(run), runInitCgroupName))
	if err := init.create(); err != nil {
		return "", "", errors.Join(err, run.remove())
	}
	return run, init, nil
}

func (group cgroup) remove() error {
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
		if err := cgroup(filepath.Join(string(group), entry.Name())).remove(); err != nil {
			return err
		}
	}
	return fileio.Remove(string(group), "cgroup "+string(group))
}

func (group cgroup) open() (*os.File, error) {
	directory, err := os.Open(string(group))
	if err != nil {
		return nil, fmt.Errorf("open cgroup %s: %w", group, err)
	}
	return directory, nil
}

func (group cgroup) kill() error {
	if err := os.WriteFile(filepath.Join(string(group), cgroupKillFile), []byte(cgroupKillRequest), cgroupWriteMode); err != nil {
		return fmt.Errorf("kill cgroup %s: %w", group, err)
	}
	return nil
}

func (group cgroup) oomKills() (uint64, error) {
	return group.counterField(cgroupMemoryEventsFile, cgroupOOMKillField)
}

func (group cgroup) field(file, name string) (string, error) {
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

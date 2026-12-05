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
	"os/exec"
	"strconv"
	"strings"
	"syscall"
)

const (
	openFileCeilingPath    = "/proc/sys/fs/nr_open"
	childOpenFileSoftLimit = 1024
)

func raiseOpenFileLimit() error {
	data, err := os.ReadFile(openFileCeilingPath)
	if err != nil {
		return fmt.Errorf("read open file ceiling: %w", err)
	}
	ceiling, err := strconv.ParseUint(strings.TrimSpace(string(data)), 10, 64)
	if err != nil {
		return fmt.Errorf("parse open file ceiling: %w", err)
	}
	limit := syscall.Rlimit{Cur: ceiling, Max: ceiling}
	if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &limit); err != nil {
		return fmt.Errorf("raise open file limit to %d: %w", ceiling, err)
	}
	return nil
}

func (children *childReaper) start(command *exec.Cmd) error {
	children.startMu.Lock()
	defer children.startMu.Unlock()
	var own syscall.Rlimit
	if err := syscall.Getrlimit(syscall.RLIMIT_NOFILE, &own); err != nil {
		return fmt.Errorf("read open file limit: %w", err)
	}
	child := syscall.Rlimit{Cur: min(own.Cur, childOpenFileSoftLimit), Max: own.Max}
	if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &child); err != nil {
		return fmt.Errorf("set child open file limit: %w", err)
	}
	startErr := command.Start()
	if err := syscall.Setrlimit(syscall.RLIMIT_NOFILE, &own); err != nil {
		return errors.Join(startErr, fmt.Errorf("restore open file limit: %w", err))
	}
	return startErr
}

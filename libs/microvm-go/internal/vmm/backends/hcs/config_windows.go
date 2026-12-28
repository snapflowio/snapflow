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

package hcs

import (
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"path/filepath"
)

const (
	MaximumProcessorLimit = 100_000
	maximumProcessors     = 2048
)

type Disk struct {
	Path     string
	ReadOnly bool
}

type Config struct {
	KernelPath              string
	InitrdPath              string
	KernelArgs              string
	MemoryBytes             int64
	Processors              int
	ProcessorLimit          int64
	ProcessorWeight         int64
	Disks                   []Disk
	GPUs                    []string
	DiskBytesPerSecond      uint64
	DiskOperationsPerSecond uint64
	DiskDirectory           string
	AccessLockPath          string
	Console                 io.Writer
	Logger                  *slog.Logger
}

func (c Config) validate() error {
	switch {
	case c.Logger == nil:
		return errors.New("a logger is required")
	case c.Console == nil:
		return errors.New("a console writer is required")
	case c.MemoryBytes < bytesPerMiB || c.MemoryBytes%bytesPerMiB != 0:
		return fmt.Errorf("memory of %d bytes is not a positive number of MiB", c.MemoryBytes)
	case c.Processors < 1 || c.Processors > maximumProcessors:
		return fmt.Errorf("%d processors is outside 1-%d", c.Processors, maximumProcessors)
	case c.ProcessorLimit < 0 || c.ProcessorLimit > MaximumProcessorLimit:
		return fmt.Errorf("processor limit %d is outside 0-%d", c.ProcessorLimit, MaximumProcessorLimit)
	}
	if !filepath.IsAbs(c.AccessLockPath) {
		return fmt.Errorf("the shared file access lock needs an absolute path, not %q", c.AccessLockPath)
	}
	if err := validateFile(c.KernelPath); err != nil {
		return err
	}
	if err := validateFile(c.InitrdPath); err != nil {
		return err
	}
	return c.validateDisks()
}

func (c Config) validateDisks() error {
	if len(c.Disks) > maximumDisks {
		return fmt.Errorf("%d disks exceed the maximum of %d", len(c.Disks), maximumDisks)
	}
	if len(c.Disks) > 0 && !filepath.IsAbs(c.DiskDirectory) {
		return fmt.Errorf("the Host Compute Service needs an absolute disk directory, not %q", c.DiskDirectory)
	}
	for _, disk := range c.Disks {
		if err := validateFile(disk.Path); err != nil {
			return err
		}
	}
	return nil
}

func validateFile(path string) error {
	if !filepath.IsAbs(path) {
		return fmt.Errorf("the Host Compute Service needs an absolute path, not %q", path)
	}
	information, err := os.Stat(path)
	if err != nil {
		return fmt.Errorf("inspect a virtual machine file: %w", err)
	}
	if information.IsDir() {
		return fmt.Errorf("virtual machine file %s is a directory", path)
	}
	return nil
}

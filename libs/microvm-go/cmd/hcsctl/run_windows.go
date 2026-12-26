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

package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
)

const (
	readyDialTimeout  = time.Second
	readyPollInterval = 10 * time.Millisecond
	accessLockName    = "shared-access.lock"
	diskLinksName     = "disks"
)

func run(ctx context.Context, arguments []string) error {
	options, err := parseRunOptions(arguments)
	if err != nil {
		return err
	}
	if err := checkHost(); err != nil {
		return err
	}
	for _, disk := range options.disks {
		if err := hcs.EnsureVirtualDisk(disk.Path); err != nil {
			return err
		}
	}
	workspace := filepath.Dir(options.kernel)
	config := hcs.Config{
		KernelPath:     options.kernel,
		InitrdPath:     options.initrd,
		KernelArgs:     options.kernelArgs,
		AccessLockPath: filepath.Join(workspace, accessLockName),
		MemoryBytes:    options.memoryMiB * bytesPerMiB,
		Processors:     options.processors,
		Disks:          options.disks,
		DiskDirectory:  filepath.Join(workspace, diskLinksName),
		GPUs:           options.gpus,
		Logger:         slog.New(slog.NewTextHandler(os.Stderr, nil)),
	}
	return boot(ctx, options, config)
}

func boot(ctx context.Context, options runOptions, config hcs.Config) (returnErr error) {
	timings := newTimeline()
	config.Console = &firstWrite{output: os.Stdout, mark: func() { timings.mark("first console output") }}
	machine, err := hcs.Create(ctx, config)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, machine.Close(ctx), timings.print(os.Stderr)) }()
	timings.mark("created")
	if err := machine.Start(ctx); err != nil {
		return err
	}
	timings.mark("started")
	runCtx, cancel := context.WithTimeout(ctx, options.stopAfter)
	defer cancel()
	if options.readyPort != 0 {
		if err := awaitPort(runCtx, machine, uint32(options.readyPort)); err != nil {
			return err
		}
		timings.mark("guest answered")
	}
	select {
	case <-machine.Exited():
	case <-runCtx.Done():
	}
	timings.mark("stop requested")
	status, err := machine.Stop(context.WithoutCancel(ctx))
	if err != nil {
		return err
	}
	timings.mark("stopped: " + status.String())
	return nil
}

func awaitPort(ctx context.Context, machine *hcs.Machine, port uint32) error {
	ticker := time.NewTicker(readyPollInterval)
	defer ticker.Stop()
	for {
		dialCtx, cancel := context.WithTimeout(ctx, readyDialTimeout)
		connection, err := machine.Dial(dialCtx, port)
		cancel()
		if err == nil {
			return connection.Close()
		}
		select {
		case <-machine.Exited():
			return fmt.Errorf("the virtual machine exited before the guest answered: %w", err)
		case <-ctx.Done():
			return fmt.Errorf("the guest did not answer: %w", err)
		case <-ticker.C:
		}
	}
}

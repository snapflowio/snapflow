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
	"errors"
	"flag"
	"fmt"
	"io"
	"path/filepath"
	"time"

	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
)

const (
	defaultMemoryMiB  = 1024
	defaultProcessors = 1
	defaultKernelArgs = "console=ttyS0 reboot=k panic=1"
	defaultStopAfter  = 30 * time.Second
	bytesPerMiB       = 1 << 20
)

type runOptions struct {
	kernel     string
	initrd     string
	kernelArgs string
	memoryMiB  int64
	processors int
	readyPort  uint
	stopAfter  time.Duration
	disks      []hcs.Disk
	gpus       []string
}

func parseRunOptions(arguments []string) (runOptions, error) {
	var options runOptions
	flags := flag.NewFlagSet("run", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&options.kernel, "kernel", "", "guest kernel built with Hyper-V drivers")
	flags.StringVar(&options.initrd, "initrd", "", "guest initrd")
	flags.StringVar(&options.kernelArgs, "kernel-args", defaultKernelArgs, "guest kernel command line")
	flags.Int64Var(&options.memoryMiB, "memory-mib", defaultMemoryMiB, "memory in MiB")
	flags.IntVar(&options.processors, "cpus", defaultProcessors, "virtual processors")
	flags.UintVar(&options.readyPort, "ready-port", 0, "guest vsock port that marks the boot as complete")
	flags.DurationVar(&options.stopAfter, "stop-after", defaultStopAfter, "time the virtual machine runs before it is stopped")
	flags.Func("gpu", "interface name of a GPU to share with the guest, from the gpus command; repeat it for more GPUs", func(name string) error {
		options.gpus = append(options.gpus, name)
		return nil
	})
	flags.Func("disk", "raw disk image to attach read-only; repeat for more disks", func(path string) error {
		absolute, err := filepath.Abs(path)
		if err != nil {
			return fmt.Errorf("resolve %s: %w", path, err)
		}
		options.disks = append(options.disks, hcs.Disk{Path: absolute, ReadOnly: true})
		return nil
	})
	if err := flags.Parse(arguments); err != nil {
		return runOptions{}, errors.Join(errUsage, err)
	}
	if err := resolveBootFiles(&options.kernel, &options.initrd); err != nil {
		return runOptions{}, err
	}
	return options, nil
}

type proveOptions struct {
	kernel string
	initrd string
}

func parseProveOptions(arguments []string) (proveOptions, error) {
	var options proveOptions
	flags := flag.NewFlagSet("prove", flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	flags.StringVar(&options.kernel, "kernel", "", "guest kernel built with Hyper-V drivers")
	flags.StringVar(&options.initrd, "initrd", "", "guest initrd")
	if err := flags.Parse(arguments); err != nil {
		return proveOptions{}, errors.Join(errUsage, err)
	}
	return options, resolveBootFiles(&options.kernel, &options.initrd)
}

func resolveBootFiles(kernel, initrd *string) error {
	if *kernel == "" || *initrd == "" {
		return fmt.Errorf("%w: --kernel and --initrd are required", errUsage)
	}
	for _, path := range []*string{kernel, initrd} {
		absolute, err := filepath.Abs(*path)
		if err != nil {
			return fmt.Errorf("resolve %s: %w", *path, err)
		}
		*path = absolute
	}
	return nil
}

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
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/blockdevice"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

type diskMount struct {
	serial     string
	target     string
	filesystem string
	flags      uintptr
	options    string
	timeout    time.Duration
}

func mountDisk(ctx context.Context, disk diskMount) error {
	source, err := resolveDisk(ctx, disk.serial, disk.timeout)
	if err != nil {
		return fmt.Errorf("wait for the %s disk: %w", disk.serial, err)
	}
	provided, err := guestconfig.HostProvided()
	if err != nil {
		return err
	}
	if !provided {
		return mount(source, disk.target, disk.filesystem, disk.flags, disk.options)
	}
	if err := bindMount(source, disk.target); err != nil {
		return err
	}
	if disk.flags == 0 {
		return nil
	}
	return mount("", disk.target, "", unix.MS_BIND|unix.MS_REMOUNT|disk.flags, "")
}

func resolveDisk(ctx context.Context, serial string, timeout time.Duration) (string, error) {
	provided, err := guestconfig.HostProvided()
	if err != nil {
		return "", err
	}
	if provided {
		return guestconfig.ProvidedDiskPath(serial), nil
	}
	waitContext, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	return blockdevice.Resolve(waitContext, serial)
}

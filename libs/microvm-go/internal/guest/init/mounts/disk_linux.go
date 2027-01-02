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

package mounts

import (
	"context"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/blockdevice"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

type DiskMount struct {
	Serial     string
	Target     string
	Filesystem string
	Flags      uintptr
	Options    string
	Timeout    time.Duration
}

func MountDisk(ctx context.Context, platform guestconfig.Platform, disk DiskMount) error {
	source, err := ResolveDisk(ctx, platform, disk.Serial, disk.Timeout)
	if err != nil {
		return fmt.Errorf("wait for the %s disk: %w", disk.Serial, err)
	}
	if !platform.HostProvided {
		return Mount(source, disk.Target, disk.Filesystem, disk.Flags, disk.Options)
	}
	if err := BindMount(source, disk.Target); err != nil {
		return err
	}
	if disk.Flags == 0 {
		return nil
	}
	return Mount("", disk.Target, "", unix.MS_BIND|unix.MS_REMOUNT|disk.Flags, "")
}

func ResolveDisk(ctx context.Context, platform guestconfig.Platform, serial string, timeout time.Duration) (string, error) {
	if platform.HostProvided {
		return guestconfig.ProvidedDiskPath(serial), nil
	}
	waitContext, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	return blockdevice.Resolve(waitContext, serial)
}

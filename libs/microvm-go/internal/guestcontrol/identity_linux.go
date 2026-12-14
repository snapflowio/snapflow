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

package guestcontrol

import (
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/snapflowio/microvm-go/internal/fileio"
	"golang.org/x/sys/unix"
)

const (
	randomDevicePath = "/dev/urandom"
	publicFileMode   = 0o644
	readOnlyFileMode = 0o444
)

func setHostname(hostname string) error {
	if err := unix.Sethostname([]byte(hostname)); err != nil {
		return fmt.Errorf("set hostname: %w", err)
	}
	return nil
}

func ApplyIdentity(hostname, machineID string) error {
	return applyIdentityFiles(identityFiles{
		hostname:      "/etc/hostname",
		hosts:         managedHostsPath,
		machineID:     "/etc/machine-id",
		dbusMachineID: "/var/lib/dbus/machine-id",
	}, hostname, machineID, setHostname)
}

type identityFiles struct {
	hostname      string
	hosts         string
	machineID     string
	dbusMachineID string
}

func applyIdentityFiles(files identityFiles, hostname, machineID string, setKernelHostname func(string) error) error {
	if err := setKernelHostname(hostname); err != nil {
		return err
	}
	committed := []string{files.hostname, files.machineID}
	if err := fileio.WriteAtomic(files.hostname, []byte(hostname+"\n"), publicFileMode); err != nil {
		return fmt.Errorf("persist hostname: %w", err)
	}
	if err := writeHostnameHosts(files.hosts, hostname); err != nil {
		return fmt.Errorf("resolve hostname locally: %w", err)
	}
	if err := fileio.WriteAtomic(files.machineID, []byte(machineID+"\n"), readOnlyFileMode); err != nil {
		return fmt.Errorf("persist machine id: %w", err)
	}
	if info, err := os.Lstat(files.dbusMachineID); err == nil && info.Mode().IsRegular() {
		if err := fileio.WriteAtomic(files.dbusMachineID, []byte(machineID+"\n"), readOnlyFileMode); err != nil {
			return fmt.Errorf("persist D-Bus machine id: %w", err)
		}
		committed = append(committed, files.dbusMachineID)
	} else if err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("inspect D-Bus machine id: %w", err)
	}
	if err := fileio.SyncPaths(committed...); err != nil {
		return fmt.Errorf("persist guest identity files: %w", err)
	}
	return nil
}

func reseedRandom(seed []byte) error {
	device, err := os.OpenFile(randomDevicePath, os.O_WRONLY, 0)
	if err != nil {
		return fmt.Errorf("open random device: %w", err)
	}
	defer device.Close()
	if _, err := device.Write(seed); err != nil {
		return fmt.Errorf("mix machine seed into the guest random pool: %w", err)
	}
	if err := unix.IoctlSetInt(int(device.Fd()), unix.RNDRESEEDCRNG, 0); err != nil {
		return fmt.Errorf("reseed guest random generator: %w", err)
	}
	return nil
}

func syncGuestClock(machineTime time.Time) error {
	if machineTime.IsZero() {
		return fmt.Errorf("machine time is required")
	}
	timespec := unix.NsecToTimespec(machineTime.UnixNano())
	if err := unix.ClockSettime(unix.CLOCK_REALTIME, &timespec); err != nil {
		return fmt.Errorf("synchronize guest clock: %w", err)
	}
	return nil
}

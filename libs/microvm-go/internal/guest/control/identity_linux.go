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

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"golang.org/x/sys/unix"
)

const (
	LocalHostnameAddress = "127.0.1.1"

	randomDevicePath  = "/dev/urandom"
	publicFileMode    = 0o644
	readOnlyFileMode  = 0o444
	hostnamePath      = "etc/hostname"
	machineIDPath     = "etc/machine-id"
	dbusMachineIDPath = "var/lib/dbus/machine-id"
)

type platformSystem struct{}

var _ guestSystem = platformSystem{}

func setHostname(hostname string) error {
	if err := unix.Sethostname([]byte(hostname)); err != nil {
		return fmt.Errorf("set hostname: %w", err)
	}
	return nil
}

func (platformSystem) applyIdentity(hostname, machineID string) error {
	if err := setHostname(hostname); err != nil {
		return err
	}
	return WithBaseRoot(func(root *os.Root) error { return WriteIdentityFiles(root, hostname, LocalHostnameAddress, machineID) })
}

func (platformSystem) writeIdentityFiles(root *os.Root, hostname, hostnameAddress, machineID string) error {
	if err := fileio.ReplaceIn(root, hostnamePath, []byte(hostname+"\n"), publicFileMode); err != nil {
		return fmt.Errorf("persist hostname: %w", err)
	}
	if err := writeHostnameHosts(root, hostname, hostnameAddress); err != nil {
		return fmt.Errorf("resolve hostname locally: %w", err)
	}
	if err := fileio.ReplaceIn(root, machineIDPath, []byte(machineID+"\n"), readOnlyFileMode); err != nil {
		return fmt.Errorf("persist machine id: %w", err)
	}
	info, err := root.Lstat(dbusMachineIDPath)
	if errors.Is(err, os.ErrNotExist) || err == nil && !info.Mode().IsRegular() {
		return nil
	}
	if err != nil {
		return fmt.Errorf("inspect D-Bus machine id: %w", err)
	}
	if err := fileio.ReplaceIn(root, dbusMachineIDPath, []byte(machineID+"\n"), readOnlyFileMode); err != nil {
		return fmt.Errorf("persist D-Bus machine id: %w", err)
	}
	return nil
}

func (platformSystem) reseedRandom(seed []byte) error {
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

func (platformSystem) syncClock(machineTime time.Time) error {
	if machineTime.IsZero() {
		return fmt.Errorf("machine time is required")
	}
	timespec := unix.NsecToTimespec(machineTime.UnixNano())
	if err := unix.ClockSettime(unix.CLOCK_REALTIME, &timespec); err != nil {
		return fmt.Errorf("synchronize guest clock: %w", err)
	}
	return nil
}

func writeHostnameHosts(root *os.Root, hostname, hostnameAddress string) error {
	file, err := readHostsFile(root)
	if err != nil {
		return err
	}
	file.blocks[hostnameHostsStart] = nil
	if hostname != "" && !mapsName(file.base, hostname) {
		file.blocks[hostnameHostsStart] = []string{hostnameAddress + "\t" + hostname}
	}
	return writeHostsFile(root, file)
}

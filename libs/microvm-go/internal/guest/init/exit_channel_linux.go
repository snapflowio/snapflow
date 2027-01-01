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

	"golang.org/x/sys/unix"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/log"
)

const (
	hostExitChannelPath = "/dev/ttyS0"
	drainOutput         = 1
)

func publishRecord(platform guestconfig.Platform, line string) (returnErr error) {
	if platform.HostProvided {
		if _, err := fmt.Fprintln(os.Stdout, line); err != nil {
			return fmt.Errorf("write record to the host: %w", err)
		}
		return nil
	}
	device, err := os.OpenFile(hostExitChannelPath, os.O_WRONLY|unix.O_NOCTTY, 0)
	if err != nil {
		return fmt.Errorf("open host exit channel %s: %w", hostExitChannelPath, err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, device.Close())
	}()
	if _, err := fmt.Fprintln(device, line); err != nil {
		return fmt.Errorf("write record to %s: %w", hostExitChannelPath, err)
	}
	if err := unix.IoctlSetInt(int(device.Fd()), unix.TCSBRK, drainOutput); err != nil {
		return fmt.Errorf("drain host exit channel %s: %w", hostExitChannelPath, err)
	}
	return nil
}

func ReportFailure(platform guestconfig.Platform, cause error) {
	logging.Log("fatal: %v", cause)
	if err := publishRecord(platform, guestlog.FormatBootFailure(cause)); err != nil {
		logging.Log("the machine was not told about the failure: %v", err)
	}
}

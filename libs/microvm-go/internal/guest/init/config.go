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
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
)

const configDeviceWaitTimeout = 2 * time.Second

func readConfig(platform guestconfig.Platform) (*guestconfig.Boot, []byte, error) {
	configDevice, err := mounts.ResolveDisk(context.Background(), platform, guestconfig.ConfigDiskSerial, configDeviceWaitTimeout)
	if err != nil {
		return nil, nil, fmt.Errorf("wait for config disk: %w", err)
	}
	device, err := os.Open(configDevice)
	if err != nil {
		return nil, nil, fmt.Errorf("open config disk: %w", err)
	}
	cfg, injectedFile, readErr := guestconfig.ReadDrive(device)
	if err := errors.Join(readErr, device.Close()); err != nil {
		return nil, nil, fmt.Errorf("read config: %w", err)
	}
	normalizeGuestInitConfig(&cfg)
	return &cfg, injectedFile, nil
}

func normalizeGuestInitConfig(cfg *guestconfig.Boot) {
	defaults := guestconfig.Defaults()
	if cfg.GuestInit.LogLevel == "" {
		cfg.GuestInit.LogLevel = defaults.LogLevel
	}
	if cfg.GuestInit.LogFilePath == "" {
		cfg.GuestInit.LogFilePath = defaults.LogFilePath
	}
}

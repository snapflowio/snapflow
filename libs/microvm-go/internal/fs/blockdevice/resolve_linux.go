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

package blockdevice

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"
)

const (
	sysBlockDirectory   = "/sys/block"
	serialAttribute     = "serial"
	deviceDirectory     = "/dev"
	serialPadding       = "\x00 \n"
	resolvePollInterval = 10 * time.Millisecond
)

func Resolve(ctx context.Context, serial string) (string, error) {
	if err := ValidateSerial(serial); err != nil {
		return "", err
	}
	ticker := time.NewTicker(resolvePollInterval)
	defer ticker.Stop()
	for {
		device, found, err := Lookup(serial)
		if err != nil || found {
			return device, err
		}
		select {
		case <-ctx.Done():
			return "", fmt.Errorf("wait for the disk with serial %q: %w", serial, context.Cause(ctx))
		case <-ticker.C:
		}
	}
}

func Lookup(serial string) (string, bool, error) {
	entries, err := os.ReadDir(sysBlockDirectory)
	if err != nil {
		return "", false, fmt.Errorf("list block devices: %w", err)
	}
	serials, ordered, err := unitSerials()
	if err != nil {
		return "", false, err
	}
	if ordered {
		return lookupUnit(entries, slices.Index(serials, serial))
	}
	return lookupSerial(entries, serial)
}

func lookupSerial(entries []fs.DirEntry, serial string) (string, bool, error) {
	for _, entry := range entries {
		content, err := os.ReadFile(filepath.Join(sysBlockDirectory, entry.Name(), serialAttribute))
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return "", false, fmt.Errorf("read the serial of block device %s: %w", entry.Name(), err)
		}
		if strings.TrimRight(string(content), serialPadding) == serial {
			return deviceNode(entry.Name())
		}
	}
	return "", false, nil
}

func deviceNode(name string) (string, bool, error) {
	device := filepath.Join(deviceDirectory, name)
	_, err := os.Stat(device)
	if errors.Is(err, os.ErrNotExist) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("stat block device %s: %w", device, err)
	}
	return device, true, nil
}

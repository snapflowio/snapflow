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
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	kernelArgumentsPath = "/proc/cmdline"
	scsiDeviceLink      = "device"
	scsiUnitAddress     = ":0:0:"
)

func unitSerials() ([]string, bool, error) {
	arguments, err := os.ReadFile(kernelArgumentsPath)
	if err != nil {
		return nil, false, fmt.Errorf("read the kernel arguments: %w", err)
	}
	for argument := range strings.FieldsSeq(string(arguments)) {
		if serials, found := strings.CutPrefix(argument, KernelArgument); found {
			return strings.Split(serials, SerialSeparator), true, nil
		}
	}
	return nil, false, nil
}

func lookupUnit(entries []fs.DirEntry, unit int) (string, bool, error) {
	if unit < 0 {
		return "", false, nil
	}
	for _, entry := range entries {
		target, err := os.Readlink(filepath.Join(sysBlockDirectory, entry.Name(), scsiDeviceLink))
		if errors.Is(err, os.ErrNotExist) {
			continue
		}
		if err != nil {
			return "", false, fmt.Errorf("read the address of block device %s: %w", entry.Name(), err)
		}
		if strings.HasSuffix(filepath.Base(target), scsiUnitAddress+strconv.Itoa(unit)) {
			return deviceNode(entry.Name())
		}
	}
	return "", false, nil
}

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

package guestconfig

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path"
	"strconv"
)

const (
	ProvidedDirectory      = "/snapflow"
	ProvidedDisksDirectory = ProvidedDirectory + "/disks"
	ProvidedPortsDirectory = ProvidedDirectory + "/ports"
	ProvidedTaskLimit      = 8192
	ProvidedIdentityLimit  = 1 << 16
)

type Platform struct {
	HostProvided bool `json:"hostProvided,omitempty"`
}

func ProvidedDiskPath(serial string) string {
	return path.Join(ProvidedDisksDirectory, serial)
}

func ProvidedPortName(port uint32) string {
	return strconv.FormatUint(uint64(port), 10)
}

func ProvidedPortPath(port uint32) string {
	return path.Join(ProvidedPortsDirectory, ProvidedPortName(port))
}

func DetectPlatform() (Platform, error) {
	_, err := os.Stat(ProvidedDirectory)
	if errors.Is(err, fs.ErrNotExist) {
		return Platform{}, nil
	}
	if err != nil {
		return Platform{}, fmt.Errorf("look for what the host provides: %w", err)
	}
	return Platform{HostProvided: true}, nil
}

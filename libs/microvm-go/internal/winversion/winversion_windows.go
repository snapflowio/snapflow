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

package winversion

import (
	"errors"
	"fmt"

	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const (
	currentVersionPath = `SOFTWARE\Microsoft\Windows NT\CurrentVersion`
	updateRevisionName = "UBR"
	releaseFormat      = "%d.%d.%d.%d"
)

type Version struct {
	Major    uint32
	Minor    uint32
	Build    uint32
	Revision uint64
}

func (v Version) String() string {
	return fmt.Sprintf(releaseFormat, v.Major, v.Minor, v.Build, v.Revision)
}

func Read() (Version, error) {
	key, err := registry.OpenKey(registry.LOCAL_MACHINE, currentVersionPath, registry.QUERY_VALUE)
	if err != nil {
		return Version{}, fmt.Errorf("open the Windows version description: %w", err)
	}
	revision, _, readErr := key.GetIntegerValue(updateRevisionName)
	if err := errors.Join(readErr, key.Close()); err != nil {
		return Version{}, fmt.Errorf("read the Windows update revision: %w", err)
	}
	release := windows.RtlGetVersion()
	return Version{Major: release.MajorVersion, Minor: release.MinorVersion, Build: release.BuildNumber, Revision: revision}, nil
}

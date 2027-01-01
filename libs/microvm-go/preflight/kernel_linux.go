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

package preflight

import (
	"fmt"
	"strconv"
	"strings"

	"golang.org/x/sys/unix"
)

const (
	MinimumKernelMajor     = 6
	MinimumKernelMinor     = 8
	kernelVersionSeparator = "."
	kernelVersionParts     = 3
	kernelMajorMinorParts  = 2
)

type KernelVersion struct {
	Major int
	Minor int
}

func (v KernelVersion) AtLeast(major, minor int) bool {
	return v.Major > major || (v.Major == major && v.Minor >= minor)
}

func (v KernelVersion) String() string {
	return strconv.Itoa(v.Major) + kernelVersionSeparator + strconv.Itoa(v.Minor)
}

func KernelRelease() (string, error) {
	var name unix.Utsname
	if err := unix.Uname(&name); err != nil {
		return "", fmt.Errorf("read the kernel release: %w", err)
	}
	return unix.ByteSliceToString(name.Release[:]), nil
}

func ParseKernelVersion(release string) (KernelVersion, error) {
	parts := strings.SplitN(strings.TrimSpace(release), kernelVersionSeparator, kernelVersionParts)
	if len(parts) < kernelMajorMinorParts {
		return KernelVersion{}, fmt.Errorf("unrecognized kernel release %q", release)
	}
	major, err := strconv.Atoi(parts[0])
	if err != nil {
		return KernelVersion{}, fmt.Errorf("parse kernel major version from %q: %w", release, err)
	}
	minor, err := strconv.Atoi(leadingDigits(parts[1]))
	if err != nil {
		return KernelVersion{}, fmt.Errorf("parse kernel minor version from %q: %w", release, err)
	}
	return KernelVersion{Major: major, Minor: minor}, nil
}

func CheckKernel() error {
	release, err := KernelRelease()
	if err != nil {
		return err
	}
	version, err := ParseKernelVersion(release)
	if err != nil {
		return err
	}
	if !version.AtLeast(MinimumKernelMajor, MinimumKernelMinor) {
		return fmt.Errorf("kernel %s is older than %d.%d, the minimum that the workload engine supports", release, MinimumKernelMajor, MinimumKernelMinor)
	}
	return nil
}

func leadingDigits(value string) string {
	end := strings.IndexFunc(value, func(r rune) bool { return r < '0' || r > '9' })
	if end < 0 {
		return value
	}
	return value[:end]
}

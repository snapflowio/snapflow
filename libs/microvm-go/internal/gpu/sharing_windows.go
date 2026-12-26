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

package gpu

import (
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go/internal/winversion"
)

const (
	build24H2 = 26100
	build25H2 = 26200
	build26H2 = 26300
	build26H1 = 28000

	fixedRevision24H2To26H2 = 8875
	fixedRevision26H1       = 2525

	r610Release      = 610
	r610FixedUpdate  = 60
	currentRelease   = 616
	currentFixUpdate = 56

	driverVersionSeparator = "."
	driverVersionParts     = 4
	driverVersionDigits    = 5
	driverReleaseDivisor   = 100
)

var (
	errNotShareable  = errors.New("this computer does not offer the GPU to virtual machines; install the current NVIDIA driver and restart the computer")
	errDriverMissing = errors.New("the NVIDIA driver is not installed")
)

type DriverVersion struct {
	release int
	update  int
}

func (v DriverVersion) String() string {
	return fmt.Sprintf("%d.%02d", v.release, v.update)
}

func (v DriverVersion) hasSecurityFixes() bool {
	switch v.release {
	case r610Release:
		return v.update >= r610FixedUpdate
	case currentRelease:
		return v.update >= currentFixUpdate
	default:
		return v.release > currentRelease
	}
}

func (a Adapter) CheckSharing() error {
	if a.fault != nil {
		return a.fault
	}
	for _, check := range []func() error{CheckWindowsUpdate, a.CheckOffered, a.CheckDriver} {
		if err := check(); err != nil {
			return err
		}
	}
	return nil
}

func CheckWindowsUpdate() error {
	installed, err := winversion.Read()
	if err != nil {
		return err
	}
	if installed.Build < build24H2 {
		return fmt.Errorf("this computer runs Windows build %d, which cannot share a GPU safely; update to Windows 11 24H2 (build %d) or later",
			installed.Build, build24H2)
	}
	fixed, known := fixedRevision(installed.Build)
	if !known {
		return fmt.Errorf("this computer runs Windows %s, a preview version whose security updates are unknown; install a released version of Windows 11", installed)
	}
	if installed.Revision < fixed {
		return fmt.Errorf("this computer runs Windows %s, which lacks the July 2026 security update for shared GPUs; install the latest Windows updates",
			installed)
	}
	return nil
}

func fixedRevision(build uint32) (revision uint64, known bool) {
	switch build {
	case build24H2, build25H2, build26H2:
		return fixedRevision24H2To26H2, true
	case build26H1:
		return fixedRevision26H1, true
	default:
		return 0, build > build26H1
	}
}

func (a Adapter) CheckOffered() error {
	if a.Interface == "" {
		return errNotShareable
	}
	return nil
}

func (a Adapter) CheckDriver() error {
	if a.DriverFiles == "" {
		return errDriverMissing
	}
	if !a.Driver.hasSecurityFixes() {
		return fmt.Errorf("the NVIDIA driver %s has known security flaws; install the current driver", a.Driver)
	}
	_, err := collectDriverFiles([]string{a.DriverFiles})
	return err
}

func parseDriverVersion(windowsVersion string) (DriverVersion, error) {
	parts := strings.Split(windowsVersion, driverVersionSeparator)
	if len(parts) != driverVersionParts {
		return DriverVersion{}, fmt.Errorf("the driver version %q is not a Windows driver version", windowsVersion)
	}
	digits := parts[2] + fmt.Sprintf("%04s", parts[3])
	if len(digits) < driverVersionDigits {
		return DriverVersion{}, fmt.Errorf("the driver version %q is too short", windowsVersion)
	}
	number, err := strconv.Atoi(digits[len(digits)-driverVersionDigits:])
	if err != nil {
		return DriverVersion{}, fmt.Errorf("read the driver version %q: %w", windowsVersion, err)
	}
	return DriverVersion{release: number / driverReleaseDivisor, update: number % driverReleaseDivisor}, nil
}

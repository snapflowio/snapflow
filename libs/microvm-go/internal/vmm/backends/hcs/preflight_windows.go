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

package hcs

import (
	"errors"
	"fmt"

	"golang.org/x/sys/windows"
)

const (
	minimumBuild   = 22000
	computeService = "vmcompute"
)

type Check struct {
	Name string
	Err  error
}

func Preflight() []Check {
	return []Check{
		{Name: "windows build", Err: CheckBuild()},
		{Name: "host compute library", Err: checkLibrary()},
		{Name: "host compute service", Err: checkService()},
		{Name: "account rights", Err: checkRights()},
	}
}

func CheckHost() error {
	return errors.Join(CheckBuild(), CheckPlatform())
}

func CheckPlatform() error {
	return errors.Join(checkLibrary(), checkService(), checkRights())
}

func CheckBuild() error {
	version := windows.RtlGetVersion()
	if version.BuildNumber < minimumBuild {
		return fmt.Errorf("windows build %d is too old; install Windows 11 (build %d) or later", version.BuildNumber, minimumBuild)
	}
	return nil
}

func checkLibrary() error {
	if _, err := loadComputeCore(); err != nil {
		return fmt.Errorf("%w; enable the Windows feature Virtual Machine Platform and restart", err)
	}
	return nil
}

func checkService() (returnErr error) {
	manager, err := windows.OpenSCManager(nil, nil, windows.SC_MANAGER_CONNECT)
	if err != nil {
		return fmt.Errorf("connect to the service manager: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseServiceHandle(manager)) }()
	name, err := windows.UTF16PtrFromString(computeService)
	if err != nil {
		return fmt.Errorf("encode the service name: %w", err)
	}
	service, err := windows.OpenService(manager, name, windows.SERVICE_QUERY_STATUS)
	if errors.Is(err, windows.ERROR_SERVICE_DOES_NOT_EXIST) {
		return fmt.Errorf("service %s is not installed; enable the Windows feature Virtual Machine Platform and restart: %w", computeService, err)
	}
	if err != nil {
		return fmt.Errorf("open service %s: %w", computeService, err)
	}
	defer func() { returnErr = errors.Join(returnErr, windows.CloseServiceHandle(service)) }()
	var status windows.SERVICE_STATUS
	if err := windows.QueryServiceStatus(service, &status); err != nil {
		return fmt.Errorf("read the state of service %s: %w", computeService, err)
	}
	if status.CurrentState != windows.SERVICE_RUNNING {
		return fmt.Errorf("service %s is not running; check that virtualization is enabled in the firmware, then start it from an administrator terminal: sc.exe start %s", computeService, computeService)
	}
	return nil
}

func checkRights() error {
	for _, group := range []windows.WELL_KNOWN_SID_TYPE{windows.WinBuiltinAdministratorsSid, windows.WinBuiltinHyperVAdminsSid} {
		account, err := windows.CreateWellKnownSid(group)
		if err != nil {
			return fmt.Errorf("resolve an administrators group: %w", err)
		}
		member, err := windows.Token(0).IsMember(account)
		if err != nil {
			return fmt.Errorf("read the account's groups: %w", err)
		}
		if member {
			return nil
		}
	}
	return ErrAccessDenied
}

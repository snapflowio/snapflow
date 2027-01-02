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

package preflight

import (
	"errors"
	"fmt"
	"os"
	"runtime"
	"slices"
	"strconv"
	"strings"
)

const (
	tunnelDevicePath          = "/dev/net/tun"
	userNamespaceLimitPath    = "/proc/sys/user/max_user_namespaces"
	userNamespaceSwitchPath   = "/proc/sys/kernel/unprivileged_userns_clone"
	userNamespacesSwitchedOff = "0"
	virtualMachineFlag        = "hypervisor"
	containerArchitecture     = "amd64"
	gvisorDetail              = "gVisor can isolate the containers of this machine"
	gvisorRemediation         = "load the tun module with `sudo modprobe tun` and allow user namespaces with `sudo sysctl user.max_user_namespaces=65536`; " +
		"on Debian also run `sudo sysctl kernel.unprivileged_userns_clone=1`"
	minimumUserNamespaces   = 1024
	userNamespaceNumberBase = 10
	userNamespaceNumberBits = 64
)

func LacksNestedVirtualization() (bool, error) {
	if _, err := os.Stat(kvmDevicePath); !errors.Is(err, os.ErrNotExist) {
		return false, err
	}
	flags, err := cpuFlags()
	if err != nil {
		return false, err
	}
	return slices.Contains(flags, virtualMachineFlag) &&
		!slices.Contains(flags, intelVirtualizationFlag) && !slices.Contains(flags, amdVirtualizationFlag), nil
}

func checkGVisor() error {
	if runtime.GOARCH != containerArchitecture {
		return errors.New("gVisor containers run on x86-64 machines only")
	}
	if _, err := os.Stat(tunnelDevicePath); err != nil {
		return fmt.Errorf("sandbox networks need %s: %w", tunnelDevicePath, err)
	}
	return checkUserNamespaces()
}

func checkUserNamespaces() error {
	allowed, err := os.ReadFile(userNamespaceSwitchPath)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("read the user namespace switch: %w", err)
	}
	if strings.TrimSpace(string(allowed)) == userNamespacesSwitchedOff {
		return errors.New("the kernel refuses user namespaces to unprivileged processes; gVisor sandboxes need them")
	}
	content, err := os.ReadFile(userNamespaceLimitPath)
	if err != nil {
		return fmt.Errorf("read the user namespace limit: %w", err)
	}
	limit, err := strconv.ParseUint(strings.TrimSpace(string(content)), userNamespaceNumberBase, userNamespaceNumberBits)
	if err != nil {
		return fmt.Errorf("parse the user namespace limit: %w", err)
	}
	if limit < minimumUserNamespaces {
		return fmt.Errorf("the kernel allows %d user namespaces; gVisor sandboxes need at least %d", limit, minimumUserNamespaces)
	}
	return nil
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package release

import "runtime"

const (
	linuxOS             = "linux"
	windowsOS           = "windows"
	windowsArchitecture = "amd64"

	linuxCommandPath   = "bin/snapflow"
	windowsCommandPath = "bin/snapflow.exe"
)

func supportedPlatform(operatingSystem, architecture string) bool {
	if operatingSystem == windowsOS {
		return architecture == windowsArchitecture
	}
	_, supported := linuxPlatforms()[architecture]
	return supported && operatingSystem == linuxOS
}

func requiredRoles(operatingSystem string) []FileRole {
	if operatingSystem == windowsOS {
		return []FileRole{RoleSnapflow, RoleKernel, RoleInitrd}
	}
	return []FileRole{RoleSnapflow, RoleCloudHypervisor, RoleKernel, RoleInitrd}
}

func hypervisorRole(operatingSystem string) FileRole {
	if operatingSystem == windowsOS {
		return RoleSnapflow
	}
	return RoleCloudHypervisor
}

func commandPath(operatingSystem string) string {
	if operatingSystem == windowsOS {
		return windowsCommandPath
	}
	return linuxCommandPath
}

func CommandPath() string {
	return commandPath(runtime.GOOS)
}

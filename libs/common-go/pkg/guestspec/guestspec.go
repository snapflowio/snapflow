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

package guestspec

const (
	SandboxUserEnvironment = "SNAPFLOW_SANDBOX_USER"
	ProjectDirEnvironment  = "SNAPFLOW_PROJECT_DIR"
)

const AuthHeader = "X-Snapflow-Guest-Token"

const (
	ToolboxService  = "toolbox"
	SSHService      = "ssh"
	TerminalService = "terminal"
	DesktopService  = "desktop"
)

const LifecycleSocket = "/run/snapflow/components/core.sock"

const (
	ToolboxPort  = 2280
	SSHPort      = 22220
	TerminalPort = 22222
	DesktopPort  = 6080
)

const (
	platformMountPath     = "/run/snapflow/platform"
	CoreArtifactName      = "core"
	DesktopArtifactName   = "desktop-extension"
	DockerArtifactName    = "docker"
	GPUArtifactName       = "gpu"
	componentsDirectory   = "components"
	toolsDirectory        = "tools"
	CoreMountPath         = platformMountPath + "/" + CoreArtifactName
	DesktopMountPath      = platformMountPath + "/" + DesktopArtifactName
	DockerMountPath       = platformMountPath + "/" + DockerArtifactName
	GuestDaemonPath       = CoreMountPath + "/" + componentsDirectory + "/snapflow-guest"
	ToolsPath             = CoreMountPath + "/" + toolsDirectory
	DockerEnginePath      = DockerMountPath + "/usr/local/bin/dockerd"
	ComputerUsePluginPath = DesktopMountPath + "/" + componentsDirectory + "/snapflow-desktop"
)

const (
	DesktopGuestRoot               = "/mnt/guest"
	DesktopWorkloadRoot            = "/mnt/workload"
	DesktopWorkloadRootEnvironment = "SNAPFLOW_DESKTOP_WORKLOAD_ROOT"
)

const (
	ComputerUsePluginName        = "snapflow-computer-use"
	ComputerUseProtocolVersion   = 1
	ComputerUseMagicCookieKey    = "SNAPFLOW_COMPUTER_USE_PLUGIN"
	ComputerUseMagicCookieValue  = "snapflow_computer_use"
	ComputerUseSelfCheckArgument = "--snapflow-self-check"
)

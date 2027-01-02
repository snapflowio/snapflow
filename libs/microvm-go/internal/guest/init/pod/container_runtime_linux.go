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

package pod

import (
	"fmt"
	"os/exec"
	"slices"

	"github.com/snapflowio/microvm-go"
	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/gpu"
	"github.com/snapflowio/microvm-go/internal/guest/init/launcher"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
)

type containerRuntime struct {
	platform     guestconfig.Platform
	config       guestconfig.ContainerConfig
	paths        ContainerPaths
	cgroup       cgroup.Group
	launch       launcher.ProcessLaunch
	binds        []launcher.Bind
	gpuLibraries string
	newVolumes   []string
	network      *network.Container
	generationID string
}

func newContainerRuntime(platform guestconfig.Platform, container guestconfig.ContainerConfig, attached *network.Container, secretEnv map[string]string, generationID string) (*containerRuntime, error) {
	capabilities, err := launcher.ResolveCapabilities(container.Privileged, container.CapAdd, container.CapDrop)
	if err != nil {
		return nil, fmt.Errorf("resolve the capabilities of container %q: %w", container.Name, err)
	}
	if err := network.ValidateSysctls(container.Sysctls); err != nil {
		return nil, fmt.Errorf("validate container %q: %w", container.Name, err)
	}
	return &containerRuntime{
		platform: platform,
		config:   container,
		paths:    ContainerPaths{Name: container.Name},
		cgroup:   cgroup.ForContainer(container.Name),
		launch: launcher.ProcessLaunch{
			Args:     process.CommandArgs(container, secretEnv),
			Env:      process.BuildWorkloadEnv(container, secretEnv),
			Workdir:  container.Workdir,
			User:     container.User,
			Platform: platform,
			Security: launcher.Security{
				Capabilities: capabilities,
				Privileged:   container.Privileged,
				Seccomp:      !container.Privileged && container.Seccomp != microvm.SeccompUnconfined,
			},
		},
		network:      attached,
		generationID: generationID,
	}, nil
}

func (rt *containerRuntime) name() string {
	return rt.config.Name
}

func (rt *containerRuntime) processSpec(hostname string) launcher.ContainerSpec {
	launch := rt.launch
	launch.Terminal = rt.config.TTY
	launch.NewVolumes = slices.Clone(rt.newVolumes)
	return launcher.ContainerSpec{
		Name:         rt.name(),
		Rootfs:       rt.paths.rootfs(),
		Binds:        slices.Clone(rt.binds),
		Launch:       launch,
		Hostname:     hostname,
		ShmSizeBytes: rt.config.ShmSizeBytes,
		Ulimits:      slices.Clone(rt.config.Ulimits),
		Sysctls:      rt.config.Sysctls,
		Init:         rt.config.Init,
		OwnCgroup:    true,
		GPU:          rt.config.GPU,
		GPULibraries: rt.gpuLibraries,
	}
}

func (rt *containerRuntime) execRequest(pid int, args []string) launcher.ExecRequest {
	launch := rt.launch
	launch.Args = slices.Clone(args)
	return launcher.ExecRequest{TargetPID: pid, Launch: launch, Ulimits: slices.Clone(rt.config.Ulimits)}
}

func (rt *containerRuntime) spawn(children *process.Reaper, group cgroup.Group, hostname string, streams *containerStreams) (*exec.Cmd, error) {
	return launcher.Launch{
		Spec: rt.processSpec(hostname), Namespaces: launcher.NamespaceFlags, Network: rt.network, Cgroup: group,
		Stdin: streams.stdin, Stdout: streams.stdout, Stderr: streams.stderr,
	}.Start(children)
}

func (rt *containerRuntime) attachGPU(gpu *gpu.Device) {
	rt.gpuLibraries = gpu.Libraries
	rt.binds = append(rt.binds, gpu.Binds...)
}

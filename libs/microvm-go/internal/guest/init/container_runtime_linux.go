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

package guestinit

import (
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"slices"
	"syscall"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"golang.org/x/sys/unix"
)

const containerNamespaceFlags = unix.CLONE_NEWNS | unix.CLONE_NEWPID | unix.CLONE_NEWUTS | unix.CLONE_NEWIPC

type containerRuntime struct {
	platform     guestconfig.Platform
	config       guestconfig.ContainerConfig
	paths        containerPaths
	cgroup       cgroup
	launch       processLaunch
	binds        []containerBind
	gpuLibraries string
	newVolumes   []string
	network      *containerNetwork
	generationID string
}

func newContainerRuntime(platform guestconfig.Platform, container guestconfig.ContainerConfig, network *containerNetwork, secretEnv map[string]string, generationID string) (*containerRuntime, error) {
	capabilities, err := resolveCapabilities(container.Privileged, container.CapAdd, container.CapDrop)
	if err != nil {
		return nil, fmt.Errorf("resolve the capabilities of container %q: %w", container.Name, err)
	}
	if err := validateSysctls(container.Sysctls); err != nil {
		return nil, fmt.Errorf("validate container %q: %w", container.Name, err)
	}
	if err := checkNumericUser(platform, container.User); err != nil {
		return nil, fmt.Errorf("validate container %q: %w", container.Name, err)
	}
	return &containerRuntime{
		platform: platform,
		config:   container,
		paths:    containerPaths{name: container.Name},
		cgroup:   containerCgroup(container.Name),
		launch: processLaunch{
			Args:     commandArgs(container, secretEnv),
			Env:      buildWorkloadEnv(container, secretEnv),
			Workdir:  container.Workdir,
			User:     container.User,
			Platform: platform,
			Security: processSecurity{
				Capabilities: capabilities,
				Privileged:   container.Privileged,
				Seccomp:      !container.Privileged && container.Seccomp != microvm.SeccompUnconfined,
			},
		},
		network:      network,
		generationID: generationID,
	}, nil
}

func (rt *containerRuntime) name() string {
	return rt.config.Name
}

func (rt *containerRuntime) processSpec(hostname string) containerProcessSpec {
	launch := rt.launch
	launch.Terminal = rt.config.TTY
	launch.NewVolumes = slices.Clone(rt.newVolumes)
	return containerProcessSpec{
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

func (rt *containerRuntime) execRequest(pid int, args []string) containerExecRequest {
	launch := rt.launch
	launch.Args = slices.Clone(args)
	return containerExecRequest{TargetPID: pid, Launch: launch, Ulimits: slices.Clone(rt.config.Ulimits)}
}

func (rt *containerRuntime) spawn(children *childReaper, group cgroup, hostname string, streams *containerStreams) (*exec.Cmd, error) {
	return containerLaunch{
		spec: rt.processSpec(hostname), namespaces: containerNamespaceFlags, network: rt.network, cgroup: group,
		stdin: streams.stdin, stdout: streams.stdout, stderr: streams.stderr,
	}.start(children)
}

type containerLaunch struct {
	spec       containerProcessSpec
	namespaces uintptr
	network    *containerNetwork
	cgroup     cgroup
	stdin      io.Reader
	stdout     io.Writer
	stderr     io.Writer
}

func (launch containerLaunch) start(children *childReaper) (*exec.Cmd, error) {
	ready, signal, err := os.Pipe()
	if err != nil {
		return nil, fmt.Errorf("create the readiness pipe of container %q: %w", launch.spec.Name, err)
	}
	command := &exec.Cmd{
		Path:       selfExecutablePath,
		Args:       []string{containerInitArgument},
		Stdin:      launch.stdin,
		Stdout:     launch.stdout,
		Stderr:     launch.stderr,
		ExtraFiles: []*os.File{signal},
		WaitDelay:  logging.WorkloadOutputDrainDelay,
		SysProcAttr: &syscall.SysProcAttr{
			Cloneflags: launch.namespaces,
			Setsid:     launch.spec.Launch.Terminal,
			Setctty:    launch.spec.Launch.Terminal,
		},
	}
	startErr := launch.network.run(func() error { return startWithSpec(children, command, launch.cgroup, launch.spec) })
	if err := errors.Join(startErr, signal.Close()); err != nil {
		return nil, errors.Join(fmt.Errorf("start container %q: %w", launch.spec.Name, err), ready.Close())
	}
	_, waitErr := io.Copy(io.Discard, ready)
	if err := errors.Join(waitErr, ready.Close()); err != nil {
		return nil, errors.Join(fmt.Errorf("wait for container %q to enter its root: %w", launch.spec.Name, err), command.Process.Kill())
	}
	return command, nil
}

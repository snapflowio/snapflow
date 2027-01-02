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

package launcher

import (
	"encoding/json"
	"fmt"
	"os"
	"runtime"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"golang.org/x/sys/unix"
)

const (
	containerInitArgument    = "snapflow-container-init"
	containerExecArgument    = "snapflow-container-exec"
	containerSpecDescriptor  = 3
	containerReadyDescriptor = 4
	SelfExecutablePath       = "/proc/self/exe"
)

type ContainerSpec struct {
	Name         string            `json:"name"`
	Rootfs       string            `json:"rootfs"`
	Binds        []Bind            `json:"binds,omitempty"`
	Launch       ProcessLaunch     `json:"launch"`
	Hostname     string            `json:"hostname"`
	ShmSizeBytes int64             `json:"shmSizeBytes"`
	Ulimits      []microvm.Ulimit  `json:"ulimits,omitempty"`
	Sysctls      map[string]string `json:"sysctls,omitempty"`
	Init         bool              `json:"init,omitempty"`
	OwnCgroup    bool              `json:"ownCgroup,omitempty"`
	GPU          bool              `json:"gpu,omitempty"`
	GPULibraries string            `json:"gpuLibraries,omitempty"`
}

type Bind struct {
	Source   string `json:"source"`
	Target   string `json:"target"`
	ReadOnly bool   `json:"readOnly,omitempty"`
	Device   bool   `json:"device,omitempty"`
}

func Reexec() {
	if len(os.Args) == 0 {
		return
	}
	switch os.Args[0] {
	case containerInitArgument:
		runtime.LockOSThread()
		runContainerInit()
	case containerExecArgument:
		runtime.LockOSThread()
		runContainerExec()
	}
}

func runContainerInit() {
	var spec ContainerSpec
	if err := readProcessSpec(&spec); err != nil {
		failLaunch(err)
	}
	if err := setupContainer(spec); err != nil {
		failLaunch(err)
	}
	if err := os.NewFile(containerReadyDescriptor, "container-ready").Close(); err != nil {
		failLaunch(fmt.Errorf("signal that the container root is ready: %w", err))
	}
	launch, err := prepareLaunch(spec.Launch)
	if err != nil {
		failLaunch(err)
	}
	switch {
	case len(launch.args) == 0:
		os.Exit(idleAsInit())
	case spec.Init:
		os.Exit(superviseAsInit(launch))
	default:
		failLaunch(&launchError{code: process.CommandNotExecutableExitCode, err: unix.Exec(launch.path, launch.args, launch.env)})
	}
}

func readProcessSpec(destination any) error {
	file := os.NewFile(containerSpecDescriptor, "container-spec")
	defer file.Close()
	if err := json.NewDecoder(file).Decode(destination); err != nil {
		return fmt.Errorf("read container process spec: %w", err)
	}
	return nil
}

func setupContainer(spec ContainerSpec) error {
	if spec.OwnCgroup {
		if err := unix.Unshare(unix.CLONE_NEWCGROUP); err != nil {
			return fmt.Errorf("give the container its own cgroup namespace: %w", err)
		}
	}
	linker, err := openGPULinker(spec.GPULibraries)
	if err != nil {
		return err
	}
	if err := enterContainerRoot(spec); err != nil {
		return err
	}
	if err := linkGPULibraries(linker, spec.GPULibraries); err != nil {
		return err
	}
	if err := unix.Sethostname([]byte(spec.Hostname)); err != nil {
		return fmt.Errorf("set container hostname: %w", err)
	}
	if err := applyContainerSysctls(spec.Launch.Platform, spec.Sysctls); err != nil {
		return err
	}
	if !spec.Launch.Security.Privileged {
		if err := maskKernelPaths(); err != nil {
			return err
		}
	}
	return applyUlimits(spec.Launch.Platform, spec.Ulimits)
}

func applyContainerSysctls(platform guestconfig.Platform, sysctls map[string]string) error {
	for key, value := range sysctls {
		path := network.ProcSysDirectory + "/" + strings.ReplaceAll(key, network.SysctlKeySeparator, "/")
		current, err := os.ReadFile(path)
		if err == nil && slices.Equal(strings.Fields(string(current)), strings.Fields(value)) {
			continue
		}
		if err := os.WriteFile(path, []byte(value), 0); err != nil {
			return settingFailure(platform, "sysctl "+key, err)
		}
	}
	return nil
}

func settingFailure(platform guestconfig.Platform, setting string, err error) error {
	if platform.HostProvided {
		return fmt.Errorf("set %s, which gVisor does not support with this value: %w", setting, err)
	}
	return fmt.Errorf("set %s: %w", setting, err)
}

func ulimitResources() map[string]int {
	return map[string]int{
		"core": unix.RLIMIT_CORE, "cpu": unix.RLIMIT_CPU, "data": unix.RLIMIT_DATA, "fsize": unix.RLIMIT_FSIZE,
		"locks": unix.RLIMIT_LOCKS, "memlock": unix.RLIMIT_MEMLOCK, "msgqueue": unix.RLIMIT_MSGQUEUE,
		"nice": unix.RLIMIT_NICE, "nofile": unix.RLIMIT_NOFILE, "nproc": unix.RLIMIT_NPROC, "rss": unix.RLIMIT_RSS,
		"rtprio": unix.RLIMIT_RTPRIO, "rttime": unix.RLIMIT_RTTIME, "sigpending": unix.RLIMIT_SIGPENDING,
		"stack": unix.RLIMIT_STACK, "as": unix.RLIMIT_AS,
	}
}

func applyUlimits(platform guestconfig.Platform, ulimits []microvm.Ulimit) error {
	resources := ulimitResources()
	for _, ulimit := range ulimits {
		resource, found := resources[strings.ToLower(ulimit.Name)]
		if !found {
			return fmt.Errorf("unknown ulimit %q", ulimit.Name)
		}
		limit := unix.Rlimit{Cur: rlimitValue(ulimit.Soft), Max: rlimitValue(ulimit.Hard)}
		var current unix.Rlimit
		if err := unix.Getrlimit(resource, &current); err == nil && current == limit {
			continue
		}
		if err := unix.Setrlimit(resource, &limit); err != nil {
			return settingFailure(platform, "ulimit "+ulimit.Name, err)
		}
	}
	return nil
}

func rlimitValue(value int64) uint64 {
	if value < 0 {
		return unix.RLIM_INFINITY
	}
	return uint64(value)
}

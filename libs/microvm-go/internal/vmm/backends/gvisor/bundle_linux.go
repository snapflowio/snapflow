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

package gvisor

import (
	"encoding/json"
	"fmt"
	"os"
	"path"

	"github.com/opencontainers/runtime-spec/specs-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

const (
	bundleDirectory      = runDirectory + "/bundle"
	stateDirectory       = runDirectory + "/state"
	portsDirectory       = runDirectory + "/ports"
	networkSocket        = runDirectory + "/network.sock"
	runtimeLog           = runDirectory + "/runtime.log"
	panicLog             = runDirectory + "/panic.log"
	bundleFile           = "config.json"
	guestInit            = "/init"
	guestPath            = "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
	imageMount           = "erofs"
	bindMount            = "bind"
	readOnlyOption       = "ro"
	readWriteOption      = "rw"
	providedMountOptions = "mode=0755,size=1m"
	openFilesLimit       = "RLIMIT_NOFILE"
	guestOpenFilesLimit  = 1 << 20
)

func runtimeArguments(request sandboxRequest) []string {
	arguments := []string{
		"--root=" + stateDirectory,
		"--log=" + runtimeLog,
		"--panic-log=" + panicLog,
		"--platform=systrap",
		"--directfs=false",
		"--ignore-cgroups",
		"--in-sandbox-cgroup=v2",
		"--host-uds=create",
		"--overlay2=root:memory",
		"--file-access-mounts=exclusive",
		"--allow-suid",
		"--net-raw",
		"--sidecar-release-enforcement-policy=ALWAYS",
	}
	if request.Network == nil {
		arguments = append(arguments, "--network=none")
	} else {
		arguments = append(arguments, "--network=sandbox", "--network-proxy-path="+networkSocket)
	}
	return append(arguments, "run", "--bundle", bundleDirectory, request.ID)
}

func writeBundle(request sandboxRequest, networkNamespace string) error {
	encoded, err := json.Marshal(bundleSpec(request, networkNamespace))
	if err != nil {
		return fmt.Errorf("encode the sandbox bundle: %w", err)
	}
	for _, directory := range []string{bundleDirectory, stateDirectory, portsDirectory} {
		if err := os.Mkdir(directory, fileio.PrivateDirectory); err != nil {
			return fmt.Errorf("create %s: %w", directory, err)
		}
	}
	if err := createMountPoints(request); err != nil {
		return err
	}
	if err := os.WriteFile(path.Join(bundleDirectory, bundleFile), encoded, fileio.PrivateFile); err != nil {
		return fmt.Errorf("write the sandbox bundle: %w", err)
	}
	return nil
}

func createMountPoints(request sandboxRequest) error {
	provided := path.Join(request.Root, guestconfig.ProvidedDirectory)
	if err := unix.Mount(temporaryFilesystem, provided, temporaryFilesystem, privateMountFlags, providedMountOptions); err != nil {
		return fmt.Errorf("mount %s: %w", provided, err)
	}
	for _, directory := range []string{guestconfig.ProvidedPortsDirectory, guestconfig.ProvidedDisksDirectory} {
		if err := os.Mkdir(path.Join(request.Root, directory), fileio.SharedDirectory); err != nil {
			return fmt.Errorf("create %s: %w", directory, err)
		}
	}
	for _, disk := range request.Disks {
		if err := disk.createMountPoint(path.Join(request.Root, guestconfig.ProvidedDiskPath(disk.Serial))); err != nil {
			return fmt.Errorf("create the mount point of the %s disk: %w", disk.Serial, err)
		}
	}
	return nil
}

func (disk sandboxDisk) createMountPoint(target string) error {
	if disk.Type == bindMount {
		info, err := os.Stat(disk.Source)
		if err != nil {
			return err
		}
		if !info.IsDir() {
			return os.WriteFile(target, nil, fileio.PrivateFile)
		}
	}
	return os.Mkdir(target, fileio.SharedDirectory)
}

func bundleSpec(request sandboxRequest, networkNamespace string) specs.Spec {
	capabilities := guestCapabilities()
	mounts := []specs.Mount{{
		Destination: guestconfig.ProvidedPortsDirectory, Type: bindMount, Source: portsDirectory,
		Options: []string{bindMount, readWriteOption},
	}}
	for _, disk := range request.Disks {
		mounts = append(mounts, disk.mount())
	}
	return specs.Spec{
		Version: specs.Version,
		Root:    &specs.Root{Path: request.Root},
		Process: &specs.Process{
			Args: []string{guestInit}, Env: []string{guestPath}, Cwd: "/",
			Capabilities: &specs.LinuxCapabilities{Bounding: capabilities, Effective: capabilities, Permitted: capabilities},
			Rlimits:      []specs.POSIXRlimit{{Type: openFilesLimit, Hard: guestOpenFilesLimit, Soft: guestOpenFilesLimit}},
		},
		Mounts: mounts,
		Linux: &specs.Linux{
			Resources: &specs.LinuxResources{Memory: &specs.LinuxMemory{Limit: &request.MemoryBytes}},
			Namespaces: []specs.LinuxNamespace{
				{Type: specs.PIDNamespace},
				{Type: specs.IPCNamespace},
				{Type: specs.UTSNamespace},
				{Type: specs.MountNamespace},
				{Type: specs.NetworkNamespace, Path: networkNamespace},
			},
		},
	}
}

func (disk sandboxDisk) mount() specs.Mount {
	access := readWriteOption
	if disk.ReadOnly {
		access = readOnlyOption
	}
	options := []string{access}
	if disk.Type == bindMount {
		options = append(options, bindMount)
	}
	return specs.Mount{
		Destination: guestconfig.ProvidedDiskPath(disk.Serial), Type: disk.Type, Source: disk.Source, Options: options,
	}
}

func guestCapabilities() []string {
	return []string{
		"CAP_CHOWN", "CAP_DAC_OVERRIDE", "CAP_DAC_READ_SEARCH", "CAP_FOWNER", "CAP_FSETID", "CAP_KILL",
		"CAP_SETGID", "CAP_SETUID", "CAP_SETPCAP", "CAP_LINUX_IMMUTABLE", "CAP_NET_BIND_SERVICE", "CAP_NET_BROADCAST",
		"CAP_NET_ADMIN", "CAP_NET_RAW", "CAP_IPC_LOCK", "CAP_IPC_OWNER", "CAP_SYS_MODULE", "CAP_SYS_RAWIO",
		"CAP_SYS_CHROOT", "CAP_SYS_PTRACE", "CAP_SYS_PACCT", "CAP_SYS_ADMIN", "CAP_SYS_BOOT", "CAP_SYS_NICE",
		"CAP_SYS_RESOURCE", "CAP_SYS_TIME", "CAP_SYS_TTY_CONFIG", "CAP_MKNOD", "CAP_LEASE", "CAP_AUDIT_WRITE",
		"CAP_AUDIT_CONTROL", "CAP_SETFCAP", "CAP_MAC_OVERRIDE", "CAP_MAC_ADMIN", "CAP_SYSLOG", "CAP_WAKE_ALARM",
		"CAP_BLOCK_SUSPEND", "CAP_AUDIT_READ", "CAP_PERFMON", "CAP_BPF", "CAP_CHECKPOINT_RESTORE",
	}
}

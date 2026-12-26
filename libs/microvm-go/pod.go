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

package microvm

import (
	"slices"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

type ContainerMountKind string

const (
	ContainerMountDataVolume   ContainerMountKind = "dataVolume"
	ContainerMountFile         ContainerMountKind = "file"
	ContainerMountDirectory    ContainerMountKind = "directory"
	ContainerMountTmpfs        ContainerMountKind = "tmpfs"
	ContainerMountDockerSocket ContainerMountKind = "dockerSocket"
)

type SeccompProfile string

const (
	SeccompDefault    SeccompProfile = "default"
	SeccompUnconfined SeccompProfile = "unconfined"
)

const (
	ContainerNetworkPod           = ""
	ContainerNetworkNone          = "none"
	ContainerNetworkServicePrefix = "service:"
)

type PodSpec struct {
	Containers    []ContainerSpec `json:"containers"`
	Ports         []PodPort       `json:"ports,omitempty"`
	Hosts         []HostAlias     `json:"hosts,omitempty"`
	SearchDomains []string        `json:"searchDomains,omitempty"`
	FilesImage    string          `json:"filesImage,omitempty"`
}

type ContainerSpec struct {
	Name            string              `json:"name"`
	Image           string              `json:"image"`
	Entrypoint      []string            `json:"entrypoint,omitempty"`
	Command         []string            `json:"command,omitzero"`
	Workdir         string              `json:"workdir,omitempty"`
	User            string              `json:"user,omitempty"`
	Hostname        string              `json:"hostname,omitempty"`
	Env             map[string]string   `json:"env,omitempty"`
	SecretEnv       map[string]string   `json:"secretEnv,omitempty"`
	AllSecretEnv    bool                `json:"allSecretEnv,omitempty"`
	SecretArguments map[string]string   `json:"secretArguments,omitempty"`
	Mounts          []ContainerMount    `json:"mounts,omitempty"`
	Workload        *guest.WorkloadSpec `json:"workload,omitempty"`
	DependsOn       []Dependency        `json:"dependsOn,omitempty"`
	CapAdd          []string            `json:"capAdd,omitempty"`
	CapDrop         []string            `json:"capDrop,omitempty"`
	Privileged      bool                `json:"privileged,omitempty"`
	GPU             bool                `json:"gpu,omitempty"`
	Seccomp         SeccompProfile      `json:"seccomp,omitempty"`
	ShmSizeBytes    int64               `json:"shmSizeBytes,omitempty"`
	Ulimits         []Ulimit            `json:"ulimits,omitempty"`
	Sysctls         map[string]string   `json:"sysctls,omitempty"`
	Init            bool                `json:"init,omitempty"`
	TTY             bool                `json:"tty,omitempty"`
	StdinOpen       bool                `json:"stdinOpen,omitempty"`
	NetworkMode     string              `json:"networkMode,omitempty"`
	NetworkAliases  []string            `json:"networkAliases,omitempty"`
}

type ContainerMount struct {
	Kind       ContainerMountKind `json:"kind"`
	Source     string             `json:"source,omitempty"`
	Target     string             `json:"target"`
	ReadOnly   bool               `json:"readOnly,omitempty"`
	Content    string             `json:"content,omitempty"`
	Executable bool               `json:"executable,omitempty"`
	Files      []MountFile        `json:"files,omitempty"`
	ImageFiles *MountImageFiles   `json:"imageFiles,omitempty"`
}

type MountImageFiles struct {
	Path   string `json:"path"`
	Digest string `json:"digest"`
}

type MountFile struct {
	Path       string `json:"path"`
	Content    string `json:"content"`
	Executable bool   `json:"executable,omitempty"`
}

type Dependency struct {
	Container string                   `json:"container"`
	Condition guest.DependsOnCondition `json:"condition"`
}

type Ulimit struct {
	Name string `json:"name"`
	Soft int64  `json:"soft"`
	Hard int64  `json:"hard"`
}

type PodPort struct {
	Container     string       `json:"container"`
	ContainerPort int          `json:"containerPort"`
	GuestPort     int          `json:"guestPort"`
	Protocol      PortProtocol `json:"protocol"`
}

type HostAlias struct {
	Address   string   `json:"address"`
	Hostnames []string `json:"hostnames"`
}

func (p PodSpec) Images() []string {
	references := make([]string, len(p.Containers))
	for index, container := range p.Containers {
		references[index] = container.Image
	}
	if p.FilesImage != "" {
		references = append(references, p.FilesImage)
	}
	return references
}

func (p PodSpec) ImageDiskIndexes() []int {
	return ImageDiskIndexes(p.Images())
}

func ImageDiskIndexes(references []string) []int {
	indexes := make([]int, len(references))
	disks := make(map[string]int, len(references))
	for position, reference := range references {
		index, found := disks[reference]
		if !found {
			index = len(disks)
			disks[reference] = index
		}
		indexes[position] = index
	}
	return indexes
}

func (p PodSpec) ContainerNames() []string {
	names := make([]string, 0, len(p.Containers))
	for _, container := range p.Containers {
		names = append(names, container.Name)
	}
	return names
}

func (p PodSpec) StopGrace() time.Duration {
	if len(p.Containers) == 0 {
		return guest.DefaultWorkloadStopGrace
	}
	var grace time.Duration
	chains := make(map[string]time.Duration, len(p.Containers))
	for range p.Containers {
		for _, container := range p.Containers {
			chain := container.Workload.StopGrace()
			for _, dependency := range container.DependsOn {
				chain = max(chain, container.Workload.StopGrace()+chains[dependency.Container])
			}
			chains[container.Name] = chain
			grace = max(grace, chain)
		}
	}
	if slices.ContainsFunc(p.Containers, ContainerSpec.mountsDockerSocket) {
		grace += guest.DefaultWorkloadStopGrace
	}
	return guest.ClampStopGrace(grace)
}

func (c ContainerSpec) mountsDockerSocket() bool {
	return slices.ContainsFunc(c.Mounts, func(mount ContainerMount) bool { return mount.Kind == ContainerMountDockerSocket })
}

func (p PodSpec) SaveTimeout() (time.Duration, bool) {
	var timeout time.Duration
	found := false
	for _, container := range p.Containers {
		if container.Workload == nil || container.Workload.Save == nil {
			continue
		}
		timeout = max(timeout, time.Duration(container.Workload.Save.TimeoutSeconds)*time.Second)
		found = true
	}
	return timeout, found
}

func (c ContainerSpec) DependencyNames() []string {
	names := make([]string, 0, len(c.DependsOn))
	for _, dependency := range c.DependsOn {
		names = append(names, dependency.Container)
	}
	return names
}

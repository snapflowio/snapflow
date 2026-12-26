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

package guestconfig

import (
	"fmt"
	"maps"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
)

const (
	DefaultWorkdir      = "/"
	NetworkSysctlPrefix = "net."
)

type PodConfig struct {
	Containers       []ContainerConfig   `json:"containers"`
	Ports            []microvm.PodPort   `json:"ports,omitempty"`
	Hosts            []microvm.HostAlias `json:"hosts,omitempty"`
	SearchDomains    []string            `json:"searchDomains,omitempty"`
	FilesImageSerial string              `json:"filesImageSerial,omitempty"`
}

type ContainerConfig struct {
	Name            string                   `json:"name"`
	ImageSerial     string                   `json:"imageSerial"`
	Args            []string                 `json:"args,omitempty"`
	Workdir         string                   `json:"workdir"`
	User            string                   `json:"user"`
	Hostname        string                   `json:"hostname,omitempty"`
	Env             map[string]string        `json:"env,omitempty"`
	SecretEnv       map[string]string        `json:"secretEnv,omitempty"`
	AllSecretEnv    bool                     `json:"allSecretEnv,omitempty"`
	SecretArguments map[string]string        `json:"secretArguments,omitempty"`
	Mounts          []microvm.ContainerMount `json:"mounts,omitempty"`
	Workload        *guest.WorkloadSpec      `json:"workload,omitempty"`
	StopSignal      string                   `json:"stopSignal"`
	DependsOn       []microvm.Dependency     `json:"dependsOn,omitempty"`
	CapAdd          []string                 `json:"capAdd,omitempty"`
	CapDrop         []string                 `json:"capDrop,omitempty"`
	Privileged      bool                     `json:"privileged,omitempty"`
	GPU             bool                     `json:"gpu,omitempty"`
	Seccomp         microvm.SeccompProfile   `json:"seccomp,omitempty"`
	ShmSizeBytes    int64                    `json:"shmSizeBytes,omitempty"`
	Ulimits         []microvm.Ulimit         `json:"ulimits,omitempty"`
	Sysctls         map[string]string        `json:"sysctls,omitempty"`
	Init            bool                     `json:"init,omitempty"`
	TTY             bool                     `json:"tty,omitempty"`
	StdinOpen       bool                     `json:"stdinOpen,omitempty"`
	NetworkMode     string                   `json:"networkMode,omitempty"`
	NetworkAliases  []string                 `json:"networkAliases,omitempty"`
}

func ResolvePod(pod microvm.PodSpec, images []Image) (microvm.PodSpec, error) {
	if references := pod.Images(); len(images) != len(references) {
		return microvm.PodSpec{}, fmt.Errorf("the pod has %d images but %d image configurations", len(references), len(images))
	}
	resolved := pod
	resolved.Containers = make([]microvm.ContainerSpec, len(pod.Containers))
	for index, container := range pod.Containers {
		resolved.Containers[index] = images[index].resolveContainer(container)
	}
	return resolved, nil
}

func (image Image) resolveContainer(container microvm.ContainerSpec) microvm.ContainerSpec {
	entrypoint, command := image.Entrypoint, image.Cmd
	if len(container.Entrypoint) > 0 {
		entrypoint, command = container.Entrypoint, nil
	}
	if container.Command != nil {
		command = container.Command
	}
	container.Entrypoint = slices.Concat(entrypoint, command)
	container.Command = nil
	container.User = image.ResolveUser(container.User)
	container.Workdir = firstNonEmpty(container.Workdir, image.WorkingDir, DefaultWorkdir)
	container.Env = mergeEnv(image.Env, container.Env)
	if workload := container.Workload; workload != nil || image.StopSignal != "" {
		resolvedWorkload := guest.WorkloadSpec{}
		if workload != nil {
			resolvedWorkload = *workload
		}
		resolvedWorkload.StopSignal = guest.ResolveStopSignal(resolvedWorkload.StopSignal, image.StopSignal)
		container.Workload = &resolvedWorkload
	}
	return container
}

func NewPodConfig(resolved microvm.PodSpec) PodConfig {
	config := PodConfig{
		Ports: slices.Clone(resolved.Ports), Hosts: slices.Clone(resolved.Hosts), SearchDomains: slices.Clone(resolved.SearchDomains),
	}
	disks := resolved.ImageDiskIndexes()
	if resolved.FilesImage != "" {
		config.FilesImageSerial = ImageDiskSerial(disks[len(resolved.Containers)])
	}
	for index, container := range resolved.Containers {
		stopSignal := ""
		if container.Workload != nil {
			stopSignal = container.Workload.StopSignal
		}
		config.Containers = append(config.Containers, ContainerConfig{
			Name: container.Name, ImageSerial: ImageDiskSerial(disks[index]),
			Args:    slices.Clone(container.Entrypoint),
			Workdir: firstNonEmpty(container.Workdir, DefaultWorkdir), User: firstNonEmpty(container.User, DefaultOSUser),
			Hostname: container.Hostname, Env: maps.Clone(container.Env),
			SecretEnv: maps.Clone(container.SecretEnv), AllSecretEnv: container.AllSecretEnv, SecretArguments: maps.Clone(container.SecretArguments), Mounts: slices.Clone(container.Mounts),
			Workload: container.Workload, StopSignal: guest.ResolveStopSignal(stopSignal, ""),
			DependsOn: slices.Clone(container.DependsOn),
			CapAdd:    slices.Clone(container.CapAdd), CapDrop: slices.Clone(container.CapDrop),
			Privileged: container.Privileged, GPU: container.GPU, Seccomp: container.Seccomp, ShmSizeBytes: container.ShmSizeBytes,
			Ulimits: slices.Clone(container.Ulimits), Sysctls: maps.Clone(container.Sysctls),
			Init: container.Init, TTY: container.TTY, StdinOpen: container.StdinOpen, NetworkMode: container.NetworkMode, NetworkAliases: slices.Clone(container.NetworkAliases),
		})
	}
	return config
}

func (pod PodConfig) Validate() error {
	members := make([]guest.PodMember, 0, len(pod.Containers))
	for _, container := range pod.Containers {
		names := make([]string, 0, len(container.DependsOn))
		for _, dependency := range container.DependsOn {
			names = append(names, dependency.Container)
		}
		members = append(members, guest.PodMember{Name: container.Name, DependsOn: names})
	}
	if err := guest.ValidatePodMembers(members); err != nil {
		return err
	}
	for _, container := range pod.Containers {
		if err := container.validate(); err != nil {
			return fmt.Errorf("validate container %q: %w", container.Name, err)
		}
	}
	return pod.validateHealthDependencies()
}

func (pod PodConfig) NetworkIsolated() bool {
	return len(pod.Containers) > 1 ||
		slices.ContainsFunc(pod.Containers, ContainerConfig.needsOwnNetwork) ||
		slices.ContainsFunc(pod.Ports, func(port microvm.PodPort) bool { return port.GuestPort != port.ContainerPort })
}

func (container ContainerConfig) needsOwnNetwork() bool {
	if container.NetworkMode != microvm.ContainerNetworkPod || len(container.NetworkAliases) > 0 {
		return true
	}
	for key := range container.Sysctls {
		if strings.HasPrefix(key, NetworkSysctlPrefix) {
			return true
		}
	}
	return false
}

func (pod PodConfig) validateHealthDependencies() error {
	healthChecked := make(map[string]bool, len(pod.Containers))
	for _, container := range pod.Containers {
		healthChecked[container.Name] = container.Workload != nil && container.Workload.Health != nil
	}
	for _, container := range pod.Containers {
		for _, dependency := range container.DependsOn {
			if !dependency.Condition.Valid() {
				return fmt.Errorf("container %q has an unsupported dependency condition %q", container.Name, dependency.Condition)
			}
			if dependency.Condition == guest.DependsOnHealthy && !healthChecked[dependency.Container] {
				return fmt.Errorf("container %q waits for %q to be healthy, but %q has no health check", container.Name, dependency.Container, dependency.Container)
			}
		}
	}
	return nil
}

func (container ContainerConfig) validate() error {
	if strings.TrimSpace(container.ImageSerial) == "" || !strings.HasPrefix(container.Workdir, DefaultWorkdir) {
		return fmt.Errorf("the image disk serial and an absolute working directory are required")
	}
	if err := container.Workload.Validate(); err != nil {
		return fmt.Errorf("validate workload lifecycle: %w", err)
	}
	if err := guest.ValidateStopSignal(container.StopSignal); err != nil {
		return fmt.Errorf("validate workload stop signal: %w", err)
	}
	return nil
}

func (container ContainerConfig) ResolveSecretEnv(values map[string]string) map[string]string {
	if container.AllSecretEnv {
		return values
	}
	selected := make(map[string]string, len(container.SecretEnv))
	for name, key := range container.SecretEnv {
		if value, exists := values[key]; exists {
			selected[name] = value
		}
	}
	return selected
}

func (container ContainerConfig) ResolveArgs(values map[string]string) []string {
	args := slices.Clone(container.Args)
	if len(container.SecretArguments) == 0 {
		return args
	}
	var replacements []string
	for _, placeholder := range slices.Sorted(maps.Keys(container.SecretArguments)) {
		if value, exists := values[container.SecretArguments[placeholder]]; exists {
			replacements = append(replacements, placeholder, value)
		}
	}
	replacer := strings.NewReplacer(replacements...)
	for index, argument := range args {
		args[index] = replacer.Replace(argument)
	}
	return args
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if trimmed := strings.TrimSpace(value); trimmed != "" {
			return trimmed
		}
	}
	return ""
}

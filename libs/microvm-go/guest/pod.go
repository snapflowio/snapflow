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

package guest

import (
	"fmt"
	"regexp"
	"time"
)

const (
	MaxPodContainers = 32

	CloudHypervisorPCISlotsPerSegment = 32
	CloudHypervisorHostBridgeSlots    = 1
	PodNetworkDeviceSlots             = 1
	PodVsockDeviceSlots               = 1
	PodEntropyDeviceSlots             = 1
	PodConsoleDeviceSlots             = 1
	PodBalloonDeviceSlots             = 1
	PodNonDiskPCISlots                = CloudHypervisorHostBridgeSlots + PodNetworkDeviceSlots + PodVsockDeviceSlots +
		PodEntropyDeviceSlots + PodConsoleDeviceSlots + PodBalloonDeviceSlots
	MaxPodDisks    = CloudHypervisorPCISlotsPerSegment - PodNonDiskPCISlots
	PodSystemDisks = 2
	DockerDisks    = 1

	MaximumContainerNameLength = 63
	ServiceDataVolumePath      = "/run/snapflow/data"
	containerNamePattern       = `^[a-zA-Z0-9][a-zA-Z0-9_.-]*$`
)

//nolint:gochecknoglobals // compiled once for container name validation
var containerNameExpression = regexp.MustCompile(containerNamePattern)

type DependsOnCondition string

const (
	DependsOnStarted               DependsOnCondition = "started"
	DependsOnHealthy               DependsOnCondition = "healthy"
	DependsOnCompletedSuccessfully DependsOnCondition = "completed_successfully"
)

type ContainerState string

const (
	ContainerCreated    ContainerState = "created"
	ContainerRunning    ContainerState = "running"
	ContainerRestarting ContainerState = "restarting"
	ContainerExited     ContainerState = "exited"
)

const MaximumHealthFailureBytes = 1 << 10

type ContainerHealth string

const (
	ContainerHealthStarting  ContainerHealth = "starting"
	ContainerHealthHealthy   ContainerHealth = "healthy"
	ContainerHealthUnhealthy ContainerHealth = "unhealthy"
)

type ContainerStatus struct {
	Name            string          `json:"name"`
	State           ContainerState  `json:"state"`
	Restarts        int             `json:"restarts"`
	RestartAttempts int             `json:"restartAttempts"`
	Termination     *Termination    `json:"termination,omitempty"`
	ReadyAt         *time.Time      `json:"readyAt,omitempty"`
	Health          ContainerHealth `json:"health,omitempty"`
	HealthFailure   string          `json:"healthFailure,omitempty"`
}

type PodStatus struct {
	Containers []ContainerStatus `json:"containers"`
	ReadyAt    *time.Time        `json:"readyAt,omitempty"`
}

type ContainerProcess struct {
	Name    string   `json:"name"`
	PID     int      `json:"pid"`
	Rootfs  string   `json:"rootfs"`
	User    string   `json:"user,omitempty"`
	Workdir string   `json:"workdir,omitempty"`
	Env     []string `json:"env,omitempty"`
}

type PodMember struct {
	Name      string
	DependsOn []string
}

type dependencyVisit uint8

const (
	dependencyUnvisited dependencyVisit = iota
	dependencyVisiting
	dependencyVisited
)

func (condition DependsOnCondition) Valid() bool {
	switch condition {
	case DependsOnStarted, DependsOnHealthy, DependsOnCompletedSuccessfully:
		return true
	default:
		return false
	}
}

func ValidateContainerName(name string) error {
	if len(name) == 0 || len(name) > MaximumContainerNameLength || !containerNameExpression.MatchString(name) {
		return fmt.Errorf("container name %q must have 1-%d letters, digits, '_', '.' or '-' and start with a letter or digit", name, MaximumContainerNameLength)
	}
	return nil
}

func ValidatePodMembers(members []PodMember) error {
	if len(members) == 0 || len(members) > MaxPodContainers {
		return fmt.Errorf("a pod needs 1-%d containers", MaxPodContainers)
	}
	dependencies := make(map[string][]string, len(members))
	for _, member := range members {
		if err := ValidateContainerName(member.Name); err != nil {
			return err
		}
		if _, exists := dependencies[member.Name]; exists {
			return fmt.Errorf("container name %q is duplicated", member.Name)
		}
		dependencies[member.Name] = member.DependsOn
	}
	return validateDependencyGraph(members, dependencies)
}

func validateDependencyGraph(members []PodMember, dependencies map[string][]string) error {
	for _, member := range members {
		for _, dependency := range member.DependsOn {
			if dependency == member.Name {
				return fmt.Errorf("container %q depends on itself", member.Name)
			}
			if _, exists := dependencies[dependency]; !exists {
				return fmt.Errorf("container %q depends on unknown container %q", member.Name, dependency)
			}
		}
	}
	visits := make(map[string]dependencyVisit, len(members))
	for _, member := range members {
		if err := visitDependencies(member.Name, dependencies, visits); err != nil {
			return err
		}
	}
	return nil
}

func visitDependencies(name string, dependencies map[string][]string, visits map[string]dependencyVisit) error {
	switch visits[name] {
	case dependencyVisited:
		return nil
	case dependencyVisiting:
		return fmt.Errorf("container %q is part of a dependency cycle", name)
	case dependencyUnvisited:
	}
	visits[name] = dependencyVisiting
	for _, dependency := range dependencies[name] {
		if err := visitDependencies(dependency, dependencies, visits); err != nil {
			return err
		}
	}
	visits[name] = dependencyVisited
	return nil
}

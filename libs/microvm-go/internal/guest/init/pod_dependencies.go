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
	"fmt"

	"github.com/snapflowio/microvm-go/guest"
)

type dependencySnapshot struct {
	started   bool
	terminal  bool
	health    guest.ContainerHealth
	succeeded bool
}

func (c *containerSupervisor) dependencySnapshot() dependencySnapshot {
	c.mu.Lock()
	defer c.mu.Unlock()
	return dependencySnapshot{
		started:   c.started,
		terminal:  c.terminal,
		health:    c.health,
		succeeded: c.exit != nil && c.exit.Code == 0 && c.exit.Reason == guest.TerminationCompleted,
	}
}

func (p *podSupervisor) dependenciesMet(container *containerSupervisor) (bool, error) {
	met := true
	for _, dependency := range container.runtime.config.DependsOn {
		target, found := p.byName[dependency.Container]
		if !found {
			return false, fmt.Errorf("dependency %q is not part of the pod", dependency.Container)
		}
		satisfied, err := dependencyCondition(dependency.Container, dependency.Condition, target.dependencySnapshot())
		if err != nil {
			return false, err
		}
		met = met && satisfied
	}
	return met, nil
}

func dependencyCondition(name string, condition guest.DependsOnCondition, snapshot dependencySnapshot) (bool, error) {
	var satisfied bool
	switch condition {
	case guest.DependsOnStarted:
		satisfied = snapshot.started
	case guest.DependsOnHealthy:
		satisfied = snapshot.health == guest.ContainerHealthHealthy
	case guest.DependsOnCompletedSuccessfully:
		satisfied = snapshot.terminal && snapshot.succeeded
	default:
		return false, fmt.Errorf("dependency %q has an unsupported condition %q", name, condition)
	}
	if !satisfied && snapshot.terminal {
		return false, fmt.Errorf("dependency %q ended before it was %s", name, condition)
	}
	return satisfied, nil
}

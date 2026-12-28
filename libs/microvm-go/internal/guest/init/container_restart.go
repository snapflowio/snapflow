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
	"context"
	"net/http"

	"github.com/snapflowio/microvm-go/guest"
)

const (
	containerNotFoundCode       = "CONTAINER_NOT_FOUND"
	podNotRunningCode           = "POD_NOT_RUNNING"
	containerNotRestartableCode = "CONTAINER_NOT_RESTARTABLE"
	containerRestartingCode     = "CONTAINER_RESTARTING"
)

func (p *podSupervisor) RestartContainer(ctx context.Context, name string) error {
	container, gate, err := p.restartable(name)
	if err != nil {
		return err
	}
	defer close(gate)
	p.output.Annotate(name, "restarting container %q on request", name)
	container.terminate(context.WithoutCancel(ctx), container.spec().StopGrace())
	return nil
}

func (p *podSupervisor) restartable(name string) (*containerSupervisor, chan struct{}, error) {
	p.mu.Lock()
	supervising := p.phase == podSupervising && !p.stopping && !p.quiesced
	container := p.byName[name]
	p.mu.Unlock()
	if container == nil {
		return nil, nil, &guest.ControlProblem{Status: http.StatusNotFound, Code: containerNotFoundCode, Message: "The pod has no container named " + name}
	}
	if !supervising {
		return nil, nil, &guest.ControlProblem{Status: http.StatusConflict, Code: podNotRunningCode, Message: "The pod is not running"}
	}
	gate, err := container.requestRestart()
	if err != nil {
		return nil, nil, err
	}
	return container, gate, nil
}

func (c *containerSupervisor) requestRestart() (chan struct{}, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.terminal {
		return nil, &guest.ControlProblem{
			Status: http.StatusConflict, Code: containerNotRestartableCode,
			Message: "Container " + c.name() + " has exited and its restart policy does not start it again",
		}
	}
	if c.restartGate != nil {
		return nil, &guest.ControlProblem{Status: http.StatusConflict, Code: containerRestartingCode, Message: "Container " + c.name() + " is already restarting"}
	}
	c.restartGate = make(chan struct{})
	return c.restartGate, nil
}

func (c *containerSupervisor) rearmForRestart(ctx context.Context) bool {
	c.mu.Lock()
	gate := c.restartGate
	c.mu.Unlock()
	if gate == nil {
		return false
	}
	select {
	case <-gate:
	case <-ctx.Done():
	}
	halted := c.pod.halted() || ctx.Err() != nil
	c.mu.Lock()
	defer c.mu.Unlock()
	c.restartGate = nil
	if halted {
		return false
	}
	c.stopping, c.forced, c.killedAfterGrace, c.started = false, false, false, false
	c.state = guest.ContainerCreated
	return true
}

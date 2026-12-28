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
	"errors"
	"fmt"
	"os"
	"slices"
	"sync"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

func (p *podSupervisor) StopWorkload(ctx context.Context, request guest.WorkloadStopRequest) (guest.Termination, error) {
	p.markStopping(false)
	budget := time.Duration(request.GraceSeconds) * time.Second
	stopContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), budget)
	defer cancel()
	p.terminateInOrder(stopContext, func(container *containerSupervisor) time.Duration {
		if request.Explicit {
			return budget
		}
		return container.spec().StopGrace()
	})
	if err := p.awaitFinished(ctx); err != nil {
		return guest.Termination{}, err
	}
	p.dockerEngine().stop(stopContext, guest.DefaultWorkloadStopGrace)
	syscall.Sync()
	return p.termination(time.Now().UTC()), nil
}

func (p *podSupervisor) KillWorkload(ctx context.Context) error {
	p.markStopping(true)
	killErr := p.dockerEngine().kill()
	for _, container := range p.configuredContainers() {
		killErr = errors.Join(killErr, container.kill())
	}
	if p.gpu != nil {
		killErr = errors.Join(killErr, p.awaitFinished(ctx))
	}
	syscall.Sync()
	return killErr
}

func (p *podSupervisor) SaveWorkload(ctx context.Context, phase guest.SavePhase) error {
	p.saveMu.Lock()
	defer p.saveMu.Unlock()
	var saveErr error
	for _, container := range p.configuredContainers() {
		if err := container.save(ctx, phase); err != nil {
			if phase == guest.SavePhasePrepare {
				return err
			}
			saveErr = errors.Join(saveErr, err)
		}
	}
	return saveErr
}

func (p *podSupervisor) PodStatus() guest.PodStatus {
	if len(p.configuredContainers()) == 0 {
		return guest.PodStatus{}
	}
	return p.status()
}

func (p *podSupervisor) terminateInOrder(ctx context.Context, grace func(*containerSupervisor) time.Duration) {
	p.eachContainer(func(container *containerSupervisor) {
		if err := p.awaitEnded(ctx, p.dependents(container)); err != nil {
			logging.Log("stopping container %q before the containers that depend on it: %v", container.name(), err)
		}
		container.terminate(ctx, grace(container))
	})
}

func (p *podSupervisor) dependents(container *containerSupervisor) []*containerSupervisor {
	return slices.DeleteFunc(slices.Clone(p.containers), func(other *containerSupervisor) bool {
		return !slices.ContainsFunc(other.runtime.config.DependsOn, func(dependency microvm.Dependency) bool {
			return dependency.Container == container.name()
		})
	})
}

func (p *podSupervisor) awaitEnded(ctx context.Context, containers []*containerSupervisor) error {
	for {
		changes := p.changes()
		if !slices.ContainsFunc(containers, (*containerSupervisor).active) {
			return nil
		}
		select {
		case <-changes:
		case <-ctx.Done():
			return fmt.Errorf("wait for containers to end: %w", context.Cause(ctx))
		}
	}
}

func (c *containerSupervisor) active() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	return !c.parked && !c.terminal
}

func (p *podSupervisor) ApplyIdentity(hostname, machineID string) error {
	p.mu.Lock()
	p.identity = podIdentity{hostname: hostname, machineID: machineID}
	p.mu.Unlock()
	var applyErr error
	for _, container := range p.configuredContainers() {
		containerHostname := p.containerHostname(container.runtime)
		applyErr = errors.Join(applyErr, container.runtime.withRootfs(func(root *os.Root) error {
			return guestcontrol.WriteIdentityFiles(root, containerHostname, container.runtime.network.hostnameAddress(), machineID)
		}))
		if process, running := container.process(); running {
			applyErr = errors.Join(applyErr, setContainerHostname(process.PID, containerHostname))
		}
	}
	return applyErr
}

func (p *podSupervisor) VolumeMountSource(mountPath string) (string, bool) {
	return volumeMountSource(p.volumes, mountPath)
}

func (p *podSupervisor) attachDockerEngine(engine *dockerEngine) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.engine = engine
}

func (p *podSupervisor) dockerEngine() *dockerEngine {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.engine
}

func (p *podSupervisor) configuredContainers() []*containerSupervisor {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.phase == podPending {
		return nil
	}
	return p.containers
}

func (p *podSupervisor) eachContainer(action func(*containerSupervisor)) {
	var group sync.WaitGroup
	for _, container := range p.configuredContainers() {
		group.Go(func() { action(container) })
	}
	group.Wait()
}

func (p *podSupervisor) awaitFinished(ctx context.Context) error {
	p.mu.Lock()
	phase := p.phase
	p.mu.Unlock()
	if phase == podPending {
		return nil
	}
	select {
	case <-p.finished:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for the pod to finish stopping: %w", context.Cause(ctx))
	}
}

func (p *podSupervisor) termination(at time.Time) guest.Termination {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.final != nil {
		return p.final.Termination(at)
	}
	reason := guest.TerminationGracefulStopped
	if p.forced {
		reason = guest.TerminationForceStopped
	}
	return guest.Termination{Reason: reason, Message: "no container was running", At: at}
}

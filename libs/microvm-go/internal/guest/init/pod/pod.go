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
	"context"
	"errors"
	"slices"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/docker"
	"github.com/snapflowio/microvm-go/internal/guest/init/gpu"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
	"github.com/snapflowio/microvm-go/internal/guest/init/report"
	"github.com/snapflowio/microvm-go/internal/guest/log"
)

type podPhase int

const (
	podPending podPhase = iota
	podSupervising
	podFinished
)

var errPodHalted = errors.New("the pod is stopping or quiesced")

type Identity struct {
	Hostname  string
	MachineID string
}

type workloadOutcome struct {
	exit          *guestlog.Exit
	StopRequested bool
}

type Supervisor struct {
	platform      guestconfig.Platform
	children      *process.Reaper
	stopRequested chan struct{}
	finished      chan struct{}
	saveMu        sync.Mutex
	volumeMu      sync.Mutex

	output     *logging.Ring
	containers []*containerSupervisor
	byName     map[string]*containerSupervisor
	engine     *docker.Engine
	gpu        *gpu.Device
	volumes    []guestconfig.VolumeMount
	onStarted  func()

	mu           sync.Mutex
	changed      chan struct{}
	phase        podPhase
	stopping     bool
	forced       bool
	quiesced     bool
	acknowledged bool
	acknowledge  func() error
	identity     Identity
	final        *guestlog.Exit
	cancel       context.CancelCauseFunc
}

func NewSupervisor(platform guestconfig.Platform, children *process.Reaper, output *logging.Ring, identity Identity, gpu *gpu.Device) *Supervisor {
	return &Supervisor{
		platform:      platform,
		children:      children,
		output:        output,
		stopRequested: make(chan struct{}),
		finished:      make(chan struct{}),
		changed:       make(chan struct{}),
		identity:      identity,
		gpu:           gpu,
	}
}

func (p *Supervisor) configure(runtimes []*containerRuntime, volumes []guestconfig.VolumeMount, onStarted func()) {
	containers := make([]*containerSupervisor, 0, len(runtimes))
	byName := make(map[string]*containerSupervisor, len(runtimes))
	for _, rt := range startOrder(runtimes) {
		container := newContainerSupervisor(rt, p)
		containers = append(containers, container)
		byName[rt.name()] = container
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	p.volumes, p.onStarted = volumes, onStarted
	p.containers, p.byName = containers, byName
}

func startOrder(runtimes []*containerRuntime) []*containerRuntime {
	ordered := make([]*containerRuntime, 0, len(runtimes))
	placed := make(map[string]bool, len(runtimes))
	startable := func(rt *containerRuntime) bool {
		return !placed[rt.name()] && !slices.ContainsFunc(rt.config.DependsOn, func(dependency microvm.Dependency) bool { return !placed[dependency.Container] })
	}
	for len(ordered) < len(runtimes) {
		progressed := false
		for _, rt := range runtimes {
			if !startable(rt) {
				continue
			}
			ordered = append(ordered, rt)
			placed[rt.name()] = true
			progressed = true
		}
		if !progressed {
			return runtimes
		}
	}
	return ordered
}

func (p *Supervisor) Run(ctx context.Context, acknowledge func() error) (workloadOutcome, error) {
	if !p.begin(acknowledge) {
		return p.finish(ctx, nil), nil
	}
	podContext, cancel := context.WithCancelCause(ctx)
	defer cancel(nil)
	p.mu.Lock()
	p.cancel = cancel
	p.mu.Unlock()
	var group sync.WaitGroup
	for _, container := range p.containers {
		group.Go(func() { container.supervise(podContext) })
	}
	group.Wait()
	outcome := p.finish(ctx, p.lastExit())
	if podContext.Err() != nil && !outcome.StopRequested {
		return outcome, context.Cause(podContext)
	}
	return outcome, nil
}

func (p *Supervisor) begin(acknowledge func() error) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.acknowledge = acknowledge
	if p.stopping {
		return false
	}
	p.phase = podSupervising
	return true
}

func (p *Supervisor) acknowledgeStart() error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.acknowledged {
		return nil
	}
	p.acknowledged = true
	return p.acknowledge()
}

func (p *Supervisor) StartAcknowledged() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.acknowledged
}

func (p *Supervisor) fail(cause error) {
	p.mu.Lock()
	cancel := p.cancel
	p.mu.Unlock()
	if cancel != nil {
		cancel(cause)
	}
}

func (p *Supervisor) lastExit() *guestlog.Exit {
	var last *containerSupervisor
	for _, container := range p.containers {
		container.mu.Lock()
		if container.exit != nil && (last == nil || container.exitedAt.After(last.exitedAt)) {
			last = container
		}
		container.mu.Unlock()
	}
	if last == nil {
		return nil
	}
	return last.finalExit()
}

func (p *Supervisor) finish(ctx context.Context, record *guestlog.Exit) workloadOutcome {
	p.releaseGPU(ctx)
	if record != nil {
		line := guestlog.FormatExit(*record)
		logging.Log("%s", line)
		if err := report.PublishRecord(p.platform, line); err != nil {
			logging.Log("publish workload exit record: %v", err)
		}
	}
	p.output.Close()
	p.mu.Lock()
	p.phase = podFinished
	p.final = record
	stopRequested := p.stopping
	p.mu.Unlock()
	close(p.finished)
	return workloadOutcome{exit: record, StopRequested: stopRequested}
}

func (p *Supervisor) notify() {
	p.mu.Lock()
	close(p.changed)
	p.changed = make(chan struct{})
	p.mu.Unlock()
}

func (p *Supervisor) changes() <-chan struct{} {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.changed
}

func (p *Supervisor) halted() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.stopping || p.quiesced
}

func (p *Supervisor) containerStarted() {
	if p.onStarted != nil {
		go p.onStarted()
	}
	go p.notify()
}

func (p *Supervisor) containerHostname(rt *containerRuntime) string {
	if rt.config.Hostname != "" {
		return rt.config.Hostname
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.identity.Hostname
}

func (p *Supervisor) awaitDependencies(ctx context.Context, container *containerSupervisor) error {
	for {
		changes := p.changes()
		if p.halted() || ctx.Err() != nil {
			return errPodHalted
		}
		satisfied, err := p.dependenciesMet(container)
		if err != nil || satisfied {
			return err
		}
		select {
		case <-changes:
		case <-ctx.Done():
			return errPodHalted
		case <-p.stopRequested:
			return errPodHalted
		}
	}
}

func (p *Supervisor) awaitResume(ctx context.Context, container *containerSupervisor) bool {
	p.mu.Lock()
	quiesced := p.quiesced && !p.stopping
	p.mu.Unlock()
	if !quiesced || ctx.Err() != nil {
		return false
	}
	container.mu.Lock()
	container.parked = true
	container.mu.Unlock()
	p.notify()
	select {
	case <-container.resume:
		return true
	case <-ctx.Done():
		return false
	case <-p.stopRequested:
		return false
	}
}

func (p *Supervisor) markStopping(forced bool) {
	p.mu.Lock()
	p.forced = p.forced || forced
	first := !p.stopping
	p.stopping = true
	p.mu.Unlock()
	if first {
		close(p.stopRequested)
	}
	p.notify()
}

func (p *Supervisor) status() guest.PodStatus {
	status := guest.PodStatus{Containers: make([]guest.ContainerStatus, 0, len(p.containers))}
	var readyAt *time.Time
	ready := len(p.containers) > 0
	for _, container := range p.containers {
		containerStatus := container.status()
		status.Containers = append(status.Containers, containerStatus)
		if completedSuccessfully(containerStatus) {
			continue
		}
		if containerStatus.ReadyAt == nil {
			ready = false
			continue
		}
		if readyAt == nil || containerStatus.ReadyAt.After(*readyAt) {
			readyAt = containerStatus.ReadyAt
		}
	}
	if ready {
		status.ReadyAt = readyAt
	}
	return status
}

func completedSuccessfully(status guest.ContainerStatus) bool {
	return status.State == guest.ContainerExited && status.Termination != nil && status.Termination.Reason == guest.TerminationCompleted
}

func (p *Supervisor) processes() []guest.ContainerProcess {
	processes := make([]guest.ContainerProcess, 0, len(p.containers))
	for _, container := range p.containers {
		if process, running := container.process(); running {
			processes = append(processes, process)
		}
	}
	return processes
}

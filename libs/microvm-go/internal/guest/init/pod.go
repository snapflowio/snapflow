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
	"slices"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/log"
)

type podPhase int

const (
	podPending podPhase = iota
	podSupervising
	podFinished
)

var errPodHalted = errors.New("the pod is stopping or quiesced")

type podIdentity struct {
	hostname  string
	machineID string
}

type workloadOutcome struct {
	exit          *guestlog.Exit
	stopRequested bool
}

type podSupervisor struct {
	children      *childReaper
	stopRequested chan struct{}
	finished      chan struct{}
	saveMu        sync.Mutex
	volumeMu      sync.Mutex

	output     *logging.Ring
	containers []*containerSupervisor
	byName     map[string]*containerSupervisor
	engine     *dockerEngine
	gpu        *guestGPU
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
	identity     podIdentity
	final        *guestlog.Exit
	cancel       context.CancelCauseFunc
}

func newPodSupervisor(children *childReaper, output *logging.Ring, identity podIdentity, gpu *guestGPU) *podSupervisor {
	return &podSupervisor{
		children:      children,
		output:        output,
		stopRequested: make(chan struct{}),
		finished:      make(chan struct{}),
		changed:       make(chan struct{}),
		identity:      identity,
		gpu:           gpu,
	}
}

func (p *podSupervisor) configure(runtimes []*containerRuntime, volumes []guestconfig.VolumeMount, onStarted func()) {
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

func (p *podSupervisor) run(ctx context.Context, acknowledge func() error) (workloadOutcome, error) {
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
	if podContext.Err() != nil && !outcome.stopRequested {
		return outcome, context.Cause(podContext)
	}
	return outcome, nil
}

func (p *podSupervisor) begin(acknowledge func() error) bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.acknowledge = acknowledge
	if p.stopping {
		return false
	}
	p.phase = podSupervising
	return true
}

func (p *podSupervisor) acknowledgeStart() error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.acknowledged {
		return nil
	}
	p.acknowledged = true
	return p.acknowledge()
}

func (p *podSupervisor) startAcknowledged() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.acknowledged
}

func (p *podSupervisor) fail(cause error) {
	p.mu.Lock()
	cancel := p.cancel
	p.mu.Unlock()
	if cancel != nil {
		cancel(cause)
	}
}

func (p *podSupervisor) lastExit() *guestlog.Exit {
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

func (p *podSupervisor) finish(ctx context.Context, record *guestlog.Exit) workloadOutcome {
	p.releaseGPU(ctx)
	if record != nil {
		line := guestlog.FormatExit(*record)
		logging.Log("%s", line)
		if err := publishRecord(line); err != nil {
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
	return workloadOutcome{exit: record, stopRequested: stopRequested}
}

func (p *podSupervisor) notify() {
	p.mu.Lock()
	close(p.changed)
	p.changed = make(chan struct{})
	p.mu.Unlock()
}

func (p *podSupervisor) changes() <-chan struct{} {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.changed
}

func (p *podSupervisor) halted() bool {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.stopping || p.quiesced
}

func (p *podSupervisor) containerStarted() {
	if p.onStarted != nil {
		go p.onStarted()
	}
	go p.notify()
}

func (p *podSupervisor) containerHostname(rt *containerRuntime) string {
	if rt.config.Hostname != "" {
		return rt.config.Hostname
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.identity.hostname
}

func (p *podSupervisor) awaitDependencies(ctx context.Context, container *containerSupervisor) error {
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

func (p *podSupervisor) awaitResume(ctx context.Context, container *containerSupervisor) bool {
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

func (p *podSupervisor) markStopping(forced bool) {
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

func (p *podSupervisor) status() guest.PodStatus {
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

func (p *podSupervisor) processes() []guest.ContainerProcess {
	processes := make([]guest.ContainerProcess, 0, len(p.containers))
	for _, container := range p.containers {
		if process, running := container.process(); running {
			processes = append(processes, process)
		}
	}
	return processes
}

func (outcome workloadOutcome) exitCode() int {
	if outcome.exit == nil {
		return 0
	}
	return outcome.exit.Code
}

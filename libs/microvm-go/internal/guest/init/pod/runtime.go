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
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/docker"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
	"github.com/snapflowio/microvm-go/internal/guest/init/report"
	"github.com/snapflowio/microvm-go/internal/guest/init/services"

	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
)

func Run(services *services.Services, cfg *guestconfig.Boot, prepared services.PreparedWorkload, pod *Supervisor, bootStarted time.Time) (workloadOutcome, error) {
	phaseStarted := time.Now()
	defer func() { pod.dockerEngine().Close(services.Ctx) }()
	runtimes, err := preparePod(services, cfg, prepared.SecretEnv, pod)
	report.LogBootMilestone(bootStarted, phaseStarted, report.BootPhaseContainers, err)
	if err != nil {
		return workloadOutcome{}, err
	}
	pod.configure(runtimes, cfg.VolumeMounts, func() {
		services.Components.DeliverContainers(services.Ctx, pod.processes)
	})
	acknowledge, err := workloadAcknowledgement(cfg, prepared)
	if err != nil {
		return workloadOutcome{}, err
	}
	phaseStarted = time.Now()
	return pod.Run(services.Ctx, func() error {
		ackErr := acknowledge()
		report.LogBootMilestone(bootStarted, phaseStarted, report.BootPhaseWorkload, ackErr)
		return ackErr
	})
}

func workloadAcknowledgement(cfg *guestconfig.Boot, prepared services.PreparedWorkload) (func() error, error) {
	if !cfg.DeferredWorkload {
		return func() error { return services.AcknowledgeWorkloadStarted(cfg) }, nil
	}
	if prepared.Initialization == nil {
		return nil, errors.New("deferred workload initialization is required")
	}
	digest := prepared.Initialization.Digest
	return func() error {
		if err := services.AcknowledgeWorkloadStarted(cfg); err != nil {
			return err
		}
		return services.AcknowledgeWorkloadInitialization(digest)
	}, nil
}

func preparePod(services *services.Services, cfg *guestconfig.Boot, secretEnv map[string]string, pod *Supervisor) ([]*containerRuntime, error) {
	attached, err := network.StartPod(services.Ctx, pod.platform, cfg)
	if err != nil {
		return nil, guest.NewFailure(guest.FailureNetworkConfiguration, "the pod network could not be configured", err)
	}
	if attached != nil {
		services.Watch(attached.Resolver.Errors())
	}
	machineResolver, err := network.MachineResolverFile(cfg)
	if err != nil {
		return nil, err
	}
	engine, err := docker.StartEngine(pod.platform, cfg, machineResolver, pod.children)
	if err != nil {
		return nil, docker.Failure(err)
	}
	pod.attachDockerEngine(engine)
	services.Watch(engine.Errors())
	runtimes, err := prepareContainers(cfg, attached, machineResolver, secretEnv, pod)
	if err != nil {
		return nil, err
	}
	if err := engine.AwaitReady(services.Ctx); err != nil {
		return nil, docker.Failure(err)
	}
	return runtimes, nil
}

func prepareContainers(cfg *guestconfig.Boot, attached *network.Pod, machineResolver []byte, secretEnv map[string]string, pod *Supervisor) ([]*containerRuntime, error) {
	if err := mountFilesImage(pod.platform, cfg.Pod.FilesImageSerial); err != nil {
		return nil, err
	}
	runtimes := make([]*containerRuntime, 0, len(cfg.Pod.Containers))
	for _, container := range cfg.Pod.Containers {
		rt, err := newContainerRuntime(pod.platform, container, attached.Container(container.Name), secretEnv, cfg.GuestInit.GenerationID)
		if err != nil {
			return nil, err
		}
		if err := rt.prepareRootfs(); err != nil {
			return nil, err
		}
		resolver := machineResolver
		if attached != nil {
			resolver = attached.ResolverContent(container.Name, cfg.Pod.SearchDomains)
		}
		if err := rt.writeFiles(pod.containerFiles(rt, resolver, cfg)); err != nil {
			return nil, fmt.Errorf("write the managed files of container %q: %w", rt.name(), err)
		}
		if err := rt.prepareMounts(container.Mounts, cfg.VolumeMounts); err != nil {
			return nil, err
		}
		if container.GPU {
			rt.attachGPU(pod.gpu)
		}
		runtimes = append(runtimes, rt)
	}
	return runtimes, nil
}

func (p *Supervisor) containerFiles(rt *containerRuntime, resolver []byte, cfg *guestconfig.Boot) containerFiles {
	hostname := p.containerHostname(rt)
	p.mu.Lock()
	defer p.mu.Unlock()
	return containerFiles{
		hostname:     hostname,
		machineID:    p.identity.MachineID,
		hosts:        cfg.Pod.Hosts,
		resolver:     resolver,
		injectedPath: cfg.InjectedFilePath,
		injected:     cfg.InjectedFile,
	}
}

func (p *Supervisor) releaseGPU(ctx context.Context) {
	if err := p.gpu.Release(ctx); err != nil {
		logging.Log("the GPU was not released cleanly: %v", err)
	}
}

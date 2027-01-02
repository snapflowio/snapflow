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

package components

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"github.com/pelletier/go-toml/v2"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control/guestsystem"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/process"
)

func WriteGuestInitConfig(cfg *guestconfig.Boot) error {
	if cfg.GuestInit.LogLevel == "" {
		cfg.GuestInit.LogLevel = guestconfig.DefaultLogLevel
	}
	if cfg.GuestInit.LogFilePath == "" {
		cfg.GuestInit.LogFilePath = guestconfig.DefaultLogFilePath
	}
	if err := cfg.GuestInit.Validate(); err != nil {
		return fmt.Errorf("validate guest init config: %w", err)
	}
	data, err := toml.Marshal(cfg.GuestInit)
	if err != nil {
		return fmt.Errorf("encode guest init config: %w", err)
	}
	if err := os.MkdirAll(filepath.Dir(guestconfig.DefaultPath), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create guest init config directory: %w", err)
	}
	if err := os.WriteFile(guestconfig.DefaultPath, data, fileio.PrivateFile); err != nil {
		return fmt.Errorf("write guest init config: %w", err)
	}
	return nil
}

type runningPlatformComponent struct {
	manifest  guest.Manifest
	process   *process.Supervisor
	deliverMu sync.Mutex
	mu        sync.Mutex
	workload  *guest.Workload
}

type Running struct {
	components []*runningPlatformComponent
}

func Start(cfg *guestconfig.Boot, children *process.Reaper) (*Running, error) {
	manifests := platformComponents(cfg)
	running := &Running{components: make([]*runningPlatformComponent, 0, len(manifests))}
	for _, manifest := range manifests {
		if !manifest.Activation.StartsAutomatically() {
			continue
		}
		if err := writeServiceCredentials(cfg, manifest); err != nil {
			return nil, errors.Join(
				fmt.Errorf("configure platform component %q credentials: %w", manifest.Name, err),
				running.Stop(),
			)
		}
		component := &runningPlatformComponent{manifest: manifest}
		process, err := process.StartSupervisor(process.Spec{
			Name:         "platform component " + manifest.Name,
			Path:         manifest.GuestPath,
			Args:         manifest.Args,
			Env:          process.BuildGuestEnv(manifest.Env),
			Socket:       manifest.LifecycleSocket,
			AfterRestart: component.redeliverWorkload,
		}, children)
		if err != nil {
			return nil, errors.Join(
				fmt.Errorf("start platform component %q: %w", manifest.Name, err),
				running.Stop(),
			)
		}
		component.process = process
		running.components = append(running.components, component)
	}
	return running, nil
}

func (r *Running) WaitForLifecycleSockets(ctx context.Context) error {
	for _, component := range r.components {
		if err := waitComponentSocket(ctx, component.manifest.LifecycleSocket); err != nil {
			return fmt.Errorf("wait for platform component %q lifecycle socket: %w", component.manifest.Name, err)
		}
	}
	return nil
}

func (r *Running) DeliverWorkload(ctx context.Context, container guestconfig.ContainerConfig, secretEnv map[string]string) error {
	for _, component := range r.components {
		workload, err := platformComponentWorkload(container, secretEnv, component.manifest)
		if err != nil {
			return fmt.Errorf("configure platform component %q workload: %w", component.manifest.Name, err)
		}
		if err := component.deliverWorkload(ctx, workload); err != nil {
			return err
		}
	}
	return nil
}

func (r *Running) DeliverContainers(ctx context.Context, processes func() []guest.ContainerProcess) {
	for _, component := range r.components {
		if err := component.deliverContainers(ctx, processes); err != nil {
			logging.Log("%v", err)
		}
	}
}

func (r *Running) Stop() error {
	if r == nil {
		return nil
	}
	processes := make([]*process.Supervisor, 0, len(r.components))
	for _, component := range r.components {
		processes = append(processes, component.process)
	}
	return stopSupervisedProcesses(processes)
}

func (c *runningPlatformComponent) deliverWorkload(ctx context.Context, workload guest.Workload) error {
	c.deliverMu.Lock()
	defer c.deliverMu.Unlock()
	c.mu.Lock()
	c.workload = &workload
	c.mu.Unlock()
	return c.notifyWorkload(ctx, workload)
}

func (c *runningPlatformComponent) deliverContainers(ctx context.Context, processes func() []guest.ContainerProcess) error {
	c.deliverMu.Lock()
	defer c.deliverMu.Unlock()
	c.mu.Lock()
	if c.workload == nil {
		c.mu.Unlock()
		return nil
	}
	c.workload.Containers = processes()
	workload := *c.workload
	c.mu.Unlock()
	return c.notifyWorkload(ctx, workload)
}

func (c *runningPlatformComponent) redeliverWorkload(ctx context.Context) error {
	if err := waitComponentSocket(ctx, c.manifest.LifecycleSocket); err != nil {
		return fmt.Errorf("wait for restarted platform component %q lifecycle socket: %w", c.manifest.Name, err)
	}
	c.mu.Lock()
	workload := c.workload
	c.mu.Unlock()
	if workload == nil {
		return nil
	}
	return c.notifyWorkload(ctx, *workload)
}

func (c *runningPlatformComponent) notifyWorkload(ctx context.Context, workload guest.Workload) error {
	hook := guest.LifecycleHook{Name: c.manifest.Name, SocketPath: c.manifest.LifecycleSocket, Operations: guest.LifecycleOperationsFor(c.manifest)}
	if err := protocol.NotifyComponent(ctx, hook, guest.LifecycleOperationWorkload, workload); err != nil {
		return fmt.Errorf("deliver workload to platform component %q: %w", c.manifest.Name, err)
	}
	return nil
}

func platformComponentWorkload(container guestconfig.ContainerConfig, secretEnv map[string]string, manifest guest.Manifest) (guest.Workload, error) {
	env := make(map[string]string, len(container.Env)+len(secretEnv)+len(manifest.EnvSources))
	for key, value := range container.Env {
		if !process.ValidEnvironmentKey(key) {
			continue
		}
		env[key] = value
	}
	maps.Copy(env, secretEnv)
	for name, source := range manifest.EnvSources {
		switch source {
		case guest.EnvironmentSourceSandboxWorkdir:
			env[name] = container.Workdir
		case guest.EnvironmentSourceSandboxOSUser:
			env[name] = container.User
		default:
			return guest.Workload{}, fmt.Errorf("unsupported environment source %q", source)
		}
	}
	return guest.Workload{Env: env}, nil
}

func writeServiceCredentials(cfg *guestconfig.Boot, manifest guest.Manifest) error {
	if err := os.MkdirAll(guest.ServiceCredentialRoot, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create guest service credential directory: %w", err)
	}
	for _, service := range manifest.Services {
		if !service.Credential {
			continue
		}
		token := strings.TrimSpace(cfg.GuestInit.GuestServiceTokens[service.Name])
		if token == "" {
			return fmt.Errorf("credential for service %q is missing", service.Name)
		}
		if err := guestsystem.WriteServiceCredential(guest.ServiceCredentialRoot, service.Name, token); err != nil {
			return fmt.Errorf("write credential for service %q: %w", service.Name, err)
		}
	}
	return nil
}

func platformComponents(cfg *guestconfig.Boot) []guest.Manifest {
	var components []guest.Manifest
	for _, bundle := range cfg.PlatformBundles {
		components = append(components, bundle.Components...)
	}
	return components
}

func stopSupervisedProcesses(processes []*process.Supervisor) error {
	var shutdownErr error
	for index := len(processes) - 1; index >= 0; index-- {
		process := processes[index]
		if process == nil {
			continue
		}
		if err := process.Stop(); err != nil {
			logging.Log("supervised process shutdown failed: %v", err)
			shutdownErr = errors.Join(shutdownErr, err)
		}
	}
	return shutdownErr
}

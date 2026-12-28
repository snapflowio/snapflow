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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/vm_windows.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"sync"
	"time"

	"github.com/Microsoft/go-winio/pkg/guid"
)

const cleanupTimeout = 30 * time.Second

type Machine struct {
	id        guid.GUID
	gpus      []string
	runtimeID guid.GUID
	system    *system
	console   *console
	links     *diskLinks
	access    *fileAccess
	readiness *readiness
	logger    *slog.Logger
	closing   sync.Once
	closeErr  error
}

func Create(ctx context.Context, config Config) (*Machine, error) {
	if err := config.validate(); err != nil {
		return nil, fmt.Errorf("validate the virtual machine: %w", err)
	}
	api, err := loadComputeCore()
	if err != nil {
		return nil, err
	}
	id, err := guid.NewV4()
	if err != nil {
		return nil, fmt.Errorf("create a virtual machine ID: %w", err)
	}
	machine := &Machine{id: id, gpus: config.GPUs, logger: config.Logger}
	if err := machine.assemble(ctx, api, config); err != nil {
		return nil, errors.Join(err, machine.Close(ctx))
	}
	return machine, nil
}

func (m *Machine) assemble(ctx context.Context, api *computeCore, config Config) (err error) {
	if m.links, err = linkDisks(config.DiskDirectory, config.Disks); err != nil {
		return err
	}
	config.Disks = m.links.disks
	if m.access, err = grantFileAccess(api, m.id, config); err != nil {
		return err
	}
	if m.console, err = listenConsole(m.id, config.Console); err != nil {
		return err
	}
	socketAccess, err := ownerAccess()
	if err != nil {
		return err
	}
	if m.system, err = createSystem(ctx, api, m.id, newDocument(config, m.console.path, socketAccess)); err != nil {
		return err
	}
	if m.runtimeID, err = m.system.runtimeID(ctx); err != nil {
		return err
	}
	m.readiness, err = m.awaitReadiness()
	return err
}

func (m *Machine) ID() string {
	return m.id.String()
}

func (m *Machine) Start(ctx context.Context) error {
	if err := m.system.start(ctx); err != nil {
		return err
	}
	if len(m.gpus) == 0 {
		return nil
	}
	return m.system.shareGPUs(ctx, m.gpus)
}

func (m *Machine) Exited() <-chan struct{} {
	return m.system.exits.exited
}

func (m *Machine) Running() bool {
	select {
	case <-m.Exited():
		return false
	default:
		return true
	}
}

func (m *Machine) Wait(ctx context.Context) (ExitStatus, error) {
	select {
	case <-m.Exited():
		return m.system.exits.status, nil
	case <-ctx.Done():
		return ExitStatus{}, fmt.Errorf("wait for the virtual machine to exit: %w", context.Cause(ctx))
	}
}

func (m *Machine) ProcessorTime(ctx context.Context) (time.Duration, error) {
	return m.system.processorTime(ctx)
}

func (m *Machine) Stop(ctx context.Context) (ExitStatus, error) {
	if m.Running() {
		if err := m.system.terminate(ctx); err != nil {
			return ExitStatus{}, err
		}
	}
	return m.Wait(ctx)
}

func (m *Machine) Close(ctx context.Context) error {
	m.closing.Do(func() {
		cleanupCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), cleanupTimeout)
		defer cancel()
		m.closeErr = m.release(cleanupCtx)
	})
	return m.closeErr
}

func (m *Machine) release(ctx context.Context) error {
	var failures []error
	if m.system != nil {
		if m.Running() {
			failures = append(failures, m.system.terminate(ctx))
		}
		m.system.close()
	}
	if m.readiness != nil {
		failures = append(failures, m.readiness.close())
	}
	if m.console != nil {
		failures = append(failures, m.console.close())
	}
	if m.access != nil {
		failures = append(failures, m.access.awaitRelease(ctx), m.access.revoke())
	}
	if m.links != nil {
		failures = append(failures, m.links.release(ctx))
	}
	return errors.Join(failures...)
}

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

package instances

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"sync"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds"
	"github.com/snapflowio/microvm-go/internal/forks"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instances/locks"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/snapshots"
	"github.com/snapflowio/microvm-go/internal/templates"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/volumes"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
)

type Config struct {
	Paths          datadir.Layout
	Launcher       *vm.Launcher
	Lifecycle      *locks.Coordinator
	Records        Records
	GPUs           *gpu.Allocator
	RestartSecrets microvm.SecretEnvSource
	Features       microvm.Features
	Logger         *slog.Logger
}

type Hooks struct {
	Instances   *Manager
	TemplateVMs TemplateVMs
	BuilderVMs  BuilderVMs
	Background  *sync.WaitGroup
}

type Subsystems struct {
	Networks    *network.Manager
	GPUDrivers  *gpu.DriverDisk
	Admission   *admission.Controller
	Images      *images.Store
	Volumes     *volumes.Manager
	Filesystems blockstore.Filesystems
	Templates   *templates.Cache
	Builds      *builds.Manager
	Snapshots   *snapshots.Manager
	Forks       *forks.Manager
}

type Manager struct {
	paths          datadir.Layout
	logger         *slog.Logger
	images         *images.Store
	launcher       *vm.Launcher
	networks       *network.Manager
	jailIdentities *jail.IdentityRegistry
	gpuAllocator   *gpu.Allocator
	gpuDrivers     *gpu.DriverDisk
	records        Records
	snapshots      *snapshots.Manager
	volumes        *volumes.Manager
	filesystems    blockstore.Filesystems
	builds         *builds.Manager
	forks          *forks.Manager
	lifecycle      *locks.Coordinator
	admission      *admission.Controller
	templates      *templates.Cache
	supervisionMu  sync.Mutex
	supervising    map[string]struct{}
	statusMu       sync.Mutex
	statusChanged  chan struct{}
	liveness       *guestLiveness
	background     sync.WaitGroup
	released       releasedConnections
	restartSecrets microvm.SecretEnvSource
	environments   environmentState
	housekeeping   chan struct{}
	features       microvm.Features
}

func NewManager(config Config) *Manager {
	return &Manager{
		paths:          config.Paths,
		logger:         config.Logger,
		launcher:       config.Launcher,
		jailIdentities: config.Launcher.Identities(),
		gpuAllocator:   config.GPUs,
		records:        config.Records,
		restartSecrets: config.RestartSecrets,
		lifecycle:      config.Lifecycle,
		supervising:    make(map[string]struct{}),
		statusChanged:  make(chan struct{}),
		liveness:       newGuestLiveness(),
		housekeeping:   make(chan struct{}, housekeepingVMs),
		features:       config.Features,
	}
}

func (m *Manager) Hooks() Hooks {
	return Hooks{
		Instances:   m,
		TemplateVMs: TemplateVMs{manager: m},
		BuilderVMs:  BuilderVMs{manager: m},
		Background:  &m.background,
	}
}

func (m *Manager) Attach(subsystems Subsystems) {
	m.networks = subsystems.Networks
	m.gpuDrivers = subsystems.GPUDrivers
	m.admission = subsystems.Admission
	m.images = subsystems.Images
	m.volumes = subsystems.Volumes
	m.filesystems = subsystems.Filesystems
	m.templates = subsystems.Templates
	m.builds = subsystems.Builds
	m.snapshots = subsystems.Snapshots
	m.forks = subsystems.Forks
}

func (m *Manager) Recover(ctx context.Context) error {
	if err := os.RemoveAll(m.paths.SystemBuildsDir()); err != nil {
		return fmt.Errorf("clear interrupted build workspaces: %w", err)
	}
	if err := os.RemoveAll(m.paths.SystemVolumeBackupsDir()); err != nil {
		return fmt.Errorf("clear interrupted volume backup workspaces: %w", err)
	}
	if err := os.RemoveAll(m.paths.SnapshotsDir()); err != nil {
		return fmt.Errorf("clear interrupted image export snapshots: %w", err)
	}
	if err := m.limitVMMemory(ctx); err != nil {
		return err
	}
	report, err := m.reconcile(ctx)
	if err != nil {
		return fmt.Errorf("reconcile microvm runtime state: %w", err)
	}
	for instanceID, instanceErr := range report.Failed {
		m.logger.ErrorContext(ctx, "quarantined instance that could not be reconciled", "instance_id", instanceID, "error", instanceErr)
	}
	if err := m.templates.Collect(ctx); err != nil {
		m.logger.WarnContext(ctx, "could not fully collect runtime templates", "error", err)
	}
	allocations, err := m.admissionAllocations(ctx)
	if err != nil {
		return fmt.Errorf("account microvm resource allocations: %w", err)
	}
	m.admission.Rebuild(ctx, allocations)
	return nil
}

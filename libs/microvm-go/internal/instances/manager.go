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

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/forks"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/snapshots"
	"github.com/snapflowio/microvm-go/internal/templates"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

type Config struct {
	Paths    datadir.Layout
	Launcher *vm.Launcher
	Records  Records
	GPUs     *gpu.Allocator
	Logger   *slog.Logger
}

type Hooks struct {
	Instances   *Manager
	TemplateVMs TemplateVMs
	BuilderVMs  BuilderVMs
	Background  *sync.WaitGroup
}

type Subsystems struct {
	Networks    *network.Manager
	Admission   *admission.Controller
	Images      *images.Store
	Volumes     *volumes.Manager
	Filesystems volumes.Filesystems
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
	records        Records
	snapshots      *snapshots.Manager
	volumes        *volumes.Manager
	filesystems    volumes.Filesystems
	builds         *builds.Manager
	forks          *forks.Manager
	lifecycle      *lockCoordinator
	admission      *admission.Controller
	templates      *templates.Cache
	templatePool   *templates.Pool
	supervisionMu  sync.Mutex
	supervising    map[string]struct{}
	background     sync.WaitGroup
	released       releasedConnections
}

func NewManager(config Config) *Manager {
	return &Manager{
		paths:          config.Paths,
		logger:         config.Logger,
		launcher:       config.Launcher,
		jailIdentities: config.Launcher.Identities(),
		gpuAllocator:   config.GPUs,
		records:        config.Records,
		lifecycle:      newLockCoordinator(),
		supervising:    make(map[string]struct{}),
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
	m.admission = subsystems.Admission
	m.images = subsystems.Images
	m.volumes = subsystems.Volumes
	m.filesystems = subsystems.Filesystems
	m.templates = subsystems.Templates
	m.templatePool = subsystems.Templates.Pool()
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
	if err := limitVMMemory(ctx); err != nil {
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

func limitVMMemory(ctx context.Context) error {
	total, err := admission.TotalMemory()
	if err != nil {
		return err
	}
	if err := jail.LimitSliceMemory(ctx, admission.AdmittableMemory(total)); err != nil {
		return fmt.Errorf("keep the machine's memory reserve out of reach of microVMs: %w", err)
	}
	return nil
}

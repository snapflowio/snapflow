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
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/erofs"
	"github.com/snapflowio/microvm-go/guest"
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
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/volumes"
	"github.com/snapflowio/microvm-go/preflight"
)

type Config struct {
	Paths                datadir.Layout
	Launcher             *vm.Launcher
	GPUs                 microvm.GPUInventory
	Builds               builds.Config
	Transfers            transfer.Policy
	GPUQuarantine        *gpu.Quarantine
	Capacity             func() (admission.Resources, error)
	GuestBundles         []guest.Bundle
	GuestBundleRegistry  *microvm.Registry
	TrustedRegistryHosts []string
	PinnedImages         []string
	TemplateCacheLimit   int
	TemplateCacheBytes   int64
	TemplateMaxUnused    time.Duration
	TemplateBuildLimit   int
	TemplatePoolSize     int
	NetworkPoolSize      int
	MachineServicePorts  []uint16
}

type Manager struct {
	paths          datadir.Layout
	images         *images.Store
	launcher       *vm.Launcher
	networks       *network.Manager
	jailIdentities *jail.IdentityRegistry
	gpuAllocator   *gpu.Allocator
	records        instanceRecords
	snapshots      *snapshots.Manager
	volumes        *volumes.Manager
	filesystems    volumes.Filesystems
	builds         *builds.Manager
	forks          *forks.Manager
	lifecycle      *lockCoordinator
	admission      *admission.Controller
	capacity       func() (admission.Resources, error)
	templates      *templates.Cache
	templatePool   *templates.Pool
	supervisionMu  sync.Mutex
	supervising    map[string]struct{}
	background     sync.WaitGroup
	released       releasedConnections
}

func NewManager(ctx context.Context, config Config) (*Manager, error) {
	networkConfig := network.Config{MachineServicePorts: config.MachineServicePorts, PoolSize: config.NetworkPoolSize}
	jailIdentities := config.Launcher.Identities()
	networkConfig.TAPOwner = func(instanceID string) (uint32, uint32, error) {
		identity, err := jailIdentities.Assign(instanceID)
		return identity.UID, identity.GID, err
	}
	networkManager := network.NewManager(networkConfig)
	cloneAvailable := preflight.CheckTemplateClones(config.Paths.DataDir()) == nil
	records := instanceRecords{paths: config.Paths}
	manager := &Manager{
		records:        records,
		jailIdentities: jailIdentities,
		paths:          config.Paths,
		launcher:       config.Launcher,
		networks:       networkManager,
		gpuAllocator:   gpu.NewAllocator(gpu.NewManager(config.GPUs, gpuQuarantine(config)), config.Paths, records),
		lifecycle:      newLockCoordinator(),
		supervising:    make(map[string]struct{}),
		capacity:       config.Capacity,
	}
	manager.filesystems = volumes.NewFilesystems(manager.maintainFilesystem)
	var err error
	if manager.admission, err = manager.newAdmission(); err != nil {
		return nil, err
	}
	erofsBuilder := builds.NewErofsBuilder(manager.admission, manager.maintainFilesystem)
	if manager.images, err = newImageStore(config, erofsBuilder, manager.protectedImageDirs); err != nil {
		return nil, err
	}
	manager.templates = templates.NewCache(templates.Config{
		Paths:           config.Paths,
		CacheEntries:    config.TemplateCacheLimit,
		CacheBytes:      config.TemplateCacheBytes,
		MaxUnusedAge:    config.TemplateMaxUnused,
		BuildLimit:      config.TemplateBuildLimit,
		PoolSize:        config.TemplatePoolSize,
		CloneAvailable:  cloneAvailable,
		SnapshotSupport: preflight.CheckSnapshots(config.Paths.DataDir()),
		NetworkConfig:   networkConfig,
		Networked:       networkManager.Capacity() > 0,
		Images:          manager.images,
		Launcher:        config.Launcher,
		Admission:       manager.admission,
		Background:      &manager.background,
		Seeds:           templateVMs{manager: manager},
		Members:         templateVMs{manager: manager},
		Instances:       manager,
	})
	manager.templatePool = manager.templates.Pool()
	if manager.builds, err = manager.newBuildManager(config); err != nil {
		return nil, err
	}
	manager.volumes = volumes.NewManager(volumes.Config{
		Paths:          config.Paths,
		Filesystems:    manager.filesystems,
		Admission:      manager.admission,
		ReserveDisk:    manager.templates.ReserveDisk,
		Hold:           manager.holdVolumeInstance,
		Transfers:      config.Transfers,
		CloneAvailable: cloneAvailable,
	})
	manager.snapshots = snapshots.NewManager(snapshots.Config{
		Paths:      config.Paths,
		VMMVersion: config.Launcher.VMMVersion(),
		Admission:  manager.admission,
		Background: &manager.background,
		Persist:    manager.persistRuntimeState,
	})
	manager.forks = forks.NewManager(forks.Config{
		Paths:          config.Paths,
		Launcher:       config.Launcher,
		Admission:      manager.admission,
		Snapshots:      manager.snapshots,
		ReclaimDisk:    manager.templates.ReclaimDisk,
		CloneAvailable: cloneAvailable,
	})
	return manager, nil
}

func (m *Manager) Images() *images.Store {
	return m.images
}

func (m *Manager) Volumes() *volumes.Manager {
	return m.volumes
}

func (m *Manager) Templates() *templates.Cache {
	return m.templates
}

func (m *Manager) Builds() *builds.Manager {
	return m.builds
}

func (m *Manager) Networks() *network.Manager {
	return m.networks
}

func (m *Manager) Admission() *admission.Controller {
	return m.admission
}

func (m *Manager) newBuildManager(config Config) (*builds.Manager, error) {
	buildConfig := config.Builds
	buildConfig.MachineGateway = network.GatewayIP
	buildConfig.Paths = config.Paths
	buildConfig.Images = m.images
	buildConfig.Transfers = config.Transfers
	buildConfig.Admission = m.admission
	buildConfig.Filesystems = m.filesystems
	buildConfig.ReclaimDisk = m.templates.ReclaimDisk
	buildConfig.VMs = builderVMs{manager: m}
	manager, err := builds.NewManager(buildConfig)
	if err != nil {
		return nil, fmt.Errorf("initialize isolated builder: %w", err)
	}
	return manager, nil
}

func (m *Manager) newAdmission() (*admission.Controller, error) {
	if m.capacity == nil {
		return nil, errors.New("microvm machine capacity probe is required")
	}
	cores, err := jail.Cores()
	if err != nil {
		return nil, fmt.Errorf("read CPU topology for whole-core admission: %w", err)
	}
	controller, err := admission.NewController(admission.Config{
		Probe: func() (admission.Resources, error) {
			capacity, err := m.capacity()
			if err != nil {
				return admission.Resources{}, err
			}
			capacity.NetworkSlots = m.networks.Capacity()
			return capacity, nil
		},
		CPUGranularity: int64(jail.ThreadsPerCore(cores)),
		Records:        m.records,
	})
	if err != nil {
		return nil, fmt.Errorf("initialize resource admission: %w", err)
	}
	return controller, nil
}

func (m *Manager) Recover(ctx context.Context) error {
	if err := os.RemoveAll(m.paths.SystemBuildsDir()); err != nil {
		return fmt.Errorf("clear interrupted build workspaces: %w", err)
	}
	if err := os.RemoveAll(m.paths.SystemVolumeBackupsDir()); err != nil {
		return fmt.Errorf("clear interrupted volume backup workspaces: %w", err)
	}
	if err := limitVMMemory(ctx); err != nil {
		return err
	}
	report, err := m.reconcile(ctx)
	if err != nil {
		return fmt.Errorf("reconcile microvm runtime state: %w", err)
	}
	for instanceID, instanceErr := range report.Failed {
		slog.ErrorContext(ctx, "quarantined instance that could not be reconciled", "instance_id", instanceID, "error", instanceErr)
	}
	if err := m.templates.Collect(ctx); err != nil {
		slog.WarnContext(ctx, "could not fully collect runtime templates", "error", err)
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

func newImageStore(config Config, builder erofs.Builder, protected images.ProtectedFunc) (*images.Store, error) {
	formatter := erofs.NewIsolatedFormatter(builder)
	trustedRegistry, err := registryHost(config.GuestBundleRegistry)
	if err != nil {
		return nil, err
	}
	store, err := images.NewStore(images.StoreConfig{
		Paths: config.Paths, Formatter: formatter, Guard: images.NewRegistryGuard(append([]string{trustedRegistry}, config.TrustedRegistryHosts...)...),
		Transfers: config.Transfers, Pinned: config.PinnedImages,
		Bundles: config.GuestBundles, BundleRegistry: config.GuestBundleRegistry, Protected: protected,
	})
	if err != nil {
		return nil, fmt.Errorf("open prepared image store: %w", err)
	}
	return store, nil
}

func registryHost(registry *microvm.Registry) (string, error) {
	if registry == nil {
		return "", nil
	}
	endpoint, err := url.Parse(registry.URL)
	if err != nil {
		return "", fmt.Errorf("parse the guest bundle registry URL: %w", err)
	}
	return endpoint.Host, nil
}

func gpuQuarantine(config Config) *gpu.Quarantine {
	if config.GPUQuarantine != nil {
		return config.GPUQuarantine
	}
	return gpu.NewQuarantine(config.Paths.SystemGPUQuarantineDir())
}

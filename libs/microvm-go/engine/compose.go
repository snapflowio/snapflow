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

package engine

import (
	"context"
	"fmt"
	"log/slog"
	"net/url"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/erofs"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds"
	"github.com/snapflowio/microvm-go/internal/builds/output"
	"github.com/snapflowio/microvm-go/internal/forks"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
	"github.com/snapflowio/microvm-go/internal/fs/scratch"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
	"github.com/snapflowio/microvm-go/internal/instances"
	"github.com/snapflowio/microvm-go/internal/instances/access"
	"github.com/snapflowio/microvm-go/internal/instances/locks"
	"github.com/snapflowio/microvm-go/internal/jail/topology"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/snapshots"
	"github.com/snapflowio/microvm-go/internal/templates"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/microvm-go/internal/volumes"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
	"github.com/snapflowio/microvm-go/preflight"
)

type composition struct {
	imageCache  *images.CacheIndex
	cfg         Config
	valid       validatedConfig
	paths       datadir.Layout
	records     instances.Records
	capacity    func(claimedDiskBytes uint64) (admission.Resources, error)
	coreVCPUs   int64
	sharesCores bool
	clones      bool
	logger      *slog.Logger
}

func (e *Engine) compose(cfg Config, valid validatedConfig, paths datadir.Layout, logger *slog.Logger) error {
	gpus := gpu.NewManager(cfg.GPUs, paths)
	cards, err := gpus.Cards()
	if err != nil {
		return fmt.Errorf("list the GPUs of this machine: %w", err)
	}
	cores, err := topology.Cores()
	if err != nil {
		return fmt.Errorf("read CPU topology for whole-core admission: %w", err)
	}
	coreVCPUs := int64(topology.ThreadsPerCore(cores))
	sharesCores, err := topology.SharesCoresAcrossGroups()
	if err != nil {
		return fmt.Errorf("detect core sharing support: %w", err)
	}
	detect := func(claimedDiskBytes uint64) (admission.Resources, error) {
		return admission.DetectCapacity(valid.dataDir, claimedDiskBytes, coreVCPUs)
	}
	imageCache := &images.CacheIndex{}
	clones := preflight.CheckTemplateClones(paths.DataDir()) == nil
	plan := composition{
		cfg:         cfg,
		valid:       valid,
		paths:       paths,
		records:     instances.NewRecords(paths, imageCache),
		imageCache:  imageCache,
		capacity:    capacityProbe(detect, listableGPUs(gpus), cfg.Offer),
		coreVCPUs:   coreVCPUs,
		sharesCores: sharesCores,
		clones:      clones,
		logger:      logger,
	}
	e.features = e.launcher.Features().Available(microvm.FeatureAvailability{
		Snapshots:      preflight.CheckSnapshots(paths.DataDir()) == nil,
		TemplateClones: clones,
		GPUs:           len(cards),
	})
	e.gpus = gpu.NewAllocator(gpus, paths, plan.records)
	lifecycle := locks.NewCoordinator()
	e.manager = instances.NewManager(instances.Config{
		Paths:          paths,
		Launcher:       e.launcher,
		Lifecycle:      lifecycle,
		Records:        plan.records,
		GPUs:           e.gpus,
		RestartSecrets: cfg.Guest.RestartSecrets,
		Features:       e.features,
		Logger:         logger,
	})
	subsystems, err := e.subsystems(plan, e.manager.Hooks())
	if err != nil {
		return err
	}
	e.manager.Attach(subsystems)
	e.access = access.New(access.Config{
		Paths:     paths,
		Launcher:  e.launcher,
		Networks:  subsystems.Networks,
		Lifecycle: lifecycle,
		Objects:   transfer.NewStreams(valid.transfers),
		Features:  e.features,
	})
	e.networks, e.admission, e.images = subsystems.Networks, subsystems.Admission, subsystems.Images
	e.volumes, e.templates, e.builds = subsystems.Volumes, subsystems.Templates, subsystems.Builds
	return nil
}

func (e *Engine) subsystems(plan composition, hooks instances.Hooks) (instances.Subsystems, error) {
	networkConfig := e.networkConfig(plan)
	networks := network.NewManager(networkConfig)
	controller, err := newAdmission(plan, networks)
	if err != nil {
		return instances.Subsystems{}, err
	}
	filesystems := blockstore.NewFilesystems(hooks.Instances)
	var cache *templates.Cache
	reclaimDisk := func(ctx context.Context, diskGiB int64, protectedIDs ...string) {
		cache.ReclaimDisk(ctx, diskGiB, protectedIDs...)
	}
	workspaces := scratch.NewStore(scratch.Config{Paths: plan.paths, Admission: controller, ReclaimDisk: reclaimDisk})
	formatter := erofs.NewIsolatedFormatter(output.NewErofsBuilder(controller, reclaimDisk, hooks.Instances), e.features.FileAttributes)
	store, err := newImageStore(plan, formatter, hooks.Instances, workspaces)
	if err != nil {
		return instances.Subsystems{}, err
	}
	var buildManager *builds.Manager
	cache = e.templateCache(plan, hooks, templates.Config{
		CloneAvailable: e.features.PreparedTemplate,
		NetworkConfig:  networkConfig,
		Networked:      networks.Capacity() > 0,
		Images:         store,
		Admission:      controller,
		EvictBuildCache: func(ctx context.Context, usedBefore time.Time) (diskusage.Reclaimed, bool, error) {
			return buildManager.EvictCache(ctx, usedBefore)
		},
		DiskPressure: templates.DiskPressure{
			HighUsagePercent: uint64(plan.valid.disk.HighUsagePercent),
			LowUsagePercent:  uint64(plan.valid.disk.LowUsagePercent),
		},
	})
	buildManager, err = newBuildManager(plan, hooks, builds.Config{
		Images: store, Admission: controller, Filesystems: filesystems, ReclaimDisk: cache.ReclaimDisk, Scratch: workspaces,
	})
	if err != nil {
		return instances.Subsystems{}, err
	}
	snapshotManager := snapshots.NewManager(snapshots.Config{
		Paths:      plan.paths,
		VMMVersion: e.launcher.VMMVersion(),
		Admission:  controller,
		Background: hooks.Background,
		Persist:    hooks.Instances,
		Logger:     plan.logger,
	})
	return instances.Subsystems{
		Networks: networks,
		GPUDrivers: gpu.NewDriverDisk(gpu.DriverDiskConfig{
			Directory: plan.paths.SystemGPUDriverDir(), Formatter: formatter, Scratch: workspaces, Logger: plan.logger,
		}),
		Admission:   controller,
		Images:      store,
		Filesystems: filesystems,
		Templates:   cache,
		Builds:      buildManager,
		Snapshots:   snapshotManager,
		Volumes: volumes.NewManager(volumes.Config{
			Paths:          plan.paths,
			Filesystems:    filesystems,
			Admission:      controller,
			ReserveDisk:    cache.ReserveDisk,
			ReclaimDisk:    cache.ReclaimDisk,
			Hold:           hooks.Instances,
			Transfers:      plan.valid.transfers,
			CloneAvailable: plan.clones,
			Features:       e.features,
			Logger:         plan.logger,
		}),
		Forks: forks.NewManager(forks.Config{
			Paths:          plan.paths,
			Launcher:       e.launcher,
			Admission:      controller,
			Snapshots:      snapshotManager,
			ReclaimDisk:    cache.ReclaimDisk,
			CloneAvailable: plan.clones,
		}),
	}, nil
}

func (e *Engine) networkConfig(plan composition) addressing.Config {
	identities := e.launcher.Identities()
	return addressing.Config{
		MachineServicePorts: append([]uint16(nil), plan.cfg.Guest.MachineServicePorts...),
		PoolSize:            plan.cfg.Network.PoolSize,
		StateDirectory:      plan.paths.SystemNetwork(),
		TAPOwner: func(instanceID string) (uint32, uint32, error) {
			identity, err := identities.Assign(instanceID)
			return identity.UID, identity.GID, err
		},
		Logger: plan.logger,
	}
}

func (e *Engine) templateCache(plan composition, hooks instances.Hooks, shared templates.Config) *templates.Cache {
	shared.Paths = plan.paths
	shared.CacheEntries = plan.cfg.Templates.CacheEntries
	shared.CacheBytes = plan.cfg.Templates.CacheBytes
	shared.MaxUnusedAge = plan.cfg.Templates.MaxUnusedAge
	shared.BuildLimit = plan.cfg.Templates.BuildLimit
	shared.Launcher = e.launcher
	shared.Seeds = hooks.TemplateVMs
	shared.Instances = hooks.Instances
	shared.Logger = plan.logger
	return templates.NewCache(shared)
}

func newBuildManager(plan composition, hooks instances.Hooks, shared builds.Config) (*builds.Manager, error) {
	shared.BuilderImage = plan.cfg.Builds.Image
	shared.WorkspaceGiB = plan.cfg.Builds.WorkspaceGiB
	shared.MachineGateway = addressing.GatewayIP
	shared.Paths = plan.paths
	shared.Transfers = plan.valid.transfers
	shared.VMs = hooks.BuilderVMs
	shared.Logger = plan.logger
	manager, err := builds.NewManager(shared)
	if err != nil {
		return nil, fmt.Errorf("initialize isolated builder: %w", err)
	}
	return manager, nil
}

func newAdmission(plan composition, networks *network.Manager) (*admission.Controller, error) {
	controller, err := admission.NewController(admission.Config{
		Probe: func(claimedDiskBytes uint64) (admission.Resources, error) {
			capacity, err := plan.capacity(claimedDiskBytes)
			if err != nil {
				return admission.Resources{}, err
			}
			capacity.NetworkSlots = networks.Capacity()
			return capacity, nil
		},
		CPUGranularity:          plan.coreVCPUs,
		SharesCoresAcrossGroups: plan.sharesCores,
		Records:                 plan.records,
		Logger:                  plan.logger,
	})
	if err != nil {
		return nil, fmt.Errorf("initialize resource admission: %w", err)
	}
	return controller, nil
}

func newImageStore(plan composition, formatter *erofs.Formatter, protected images.Protector, workspaces *scratch.Store) (*images.Store, error) {
	trustedRegistry, err := registryHost(plan.valid.registry)
	if err != nil {
		return nil, err
	}
	store, err := images.NewStore(images.StoreConfig{
		Paths:          plan.paths,
		Formatter:      formatter,
		Guard:          ociregistry.NewRegistryGuard(append([]string{trustedRegistry}, plan.cfg.Images.TrustedRegistryHosts...)...),
		Transfers:      plan.valid.transfers,
		Pinned:         append([]string(nil), plan.cfg.Images.PinnedImages...),
		Bundles:        append([]guest.Bundle(nil), plan.cfg.Guest.Bundles...),
		BundleRegistry: plan.valid.registry,
		Protected:      protected,
		Cache:          plan.imageCache,
		Scratch:        workspaces,
		Logger:         plan.logger,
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

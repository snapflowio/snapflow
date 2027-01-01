// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"fmt"
	"path/filepath"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/agent/presence"
	"github.com/snapflowio/snapflow/internal/agent/telemetry"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/workloads/logship"
	"github.com/snapflowio/snapflow/internal/workloads/podmetrics"
	"github.com/snapflowio/snapflow/internal/workloads/reconcile"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
)

const (
	templateCacheEntries = 64
	templateCacheBytes   = 128 << 30
	templateBuildLimit   = 4
	gvisorDirectoryName  = "gvisor"
)

func (daemon *Daemon) openRuntime(ctx context.Context, ready *foundation, prepared *services) error {
	runtimeConfig, policy := daemon.cfg.Runtime, ready.session.RuntimePolicy()
	hypervisor, err := daemon.selectHypervisor(ctx, ready)
	if err != nil {
		return err
	}
	gpus, err := daemon.offeredGPUs(ctx, ready.isolation)
	if err != nil {
		return err
	}
	vmRuntime, err := vmruntime.Open(ctx, vmruntime.Config{
		DataDir: runtimeConfig.DataDirectory, Release: ready.release, Hypervisor: hypervisor,
		GuestRegistryURL:     policy.GuestRegistryUrl,
		SerialConsoleEnabled: policy.SerialConsoleEnabled,
		MachineServicePorts:  runtimeConfig.MachineServicePorts,
		RestartSecrets:       reconcile.RestartSecrets(daemon.client, ready.database),
		TemplateCacheEntries: templateCacheEntries,
		TemplateCacheBytes:   templateCacheBytes,
		TemplateMaxUnusedAge: runtimeConfig.TemplateMaxUnusedAge,
		TemplateBuildLimit:   templateBuildLimit,
		BuilderWorkspaceGiB:  runtimeConfig.BuilderWorkspaceGiB,
		NetworkPoolSize:      runtimeConfig.NetworkPoolSize,
		Disk: engine.DiskConfig{
			HighUsagePercent: runtimeConfig.DiskHighUsagePercent, LowUsagePercent: runtimeConfig.DiskLowUsagePercent,
		},
		Offer: microvm.Offer{
			CPUVCPUs: runtimeConfig.OfferedVCPUs, MemoryGiB: runtimeConfig.OfferedMemoryGiB, DiskGiB: runtimeConfig.OfferedDiskGiB,
		},
		TrustedRegistryHosts: daemon.cfg.Profile.TrustedRegistryHosts,
		Preflight:            ready.preflight,
		GPUs:                 gpus,
		Logger:               daemon.logger,
	})
	if err != nil {
		return fmt.Errorf("initialize microVM workload runtime: %w", err)
	}
	prepared.machineInventory = machineInventory(vmRuntime.GPUCards)
	if prepared.presence, err = presence.Open(ctx, presence.Dependencies{
		HasGPU: len(gpus) > 0, NoticesGPUUse: daemon.rentsOnlyWhenIdle,
		GPUCards: vmRuntime.GPUCards, GPUUsage: preflight.GPUUsage,
	}); err != nil {
		return err
	}
	daemon.closers.push("host presence", prepared.presence.Close)
	vmRuntime.OfferGPUs(func(card microvm.GPUCard) microvm.GPUOffering {
		return daemon.gpuOffering(card, prepared.presence.Present())
	})
	prepared.runtime = vmRuntime
	return nil
}

func (daemon *Daemon) selectHypervisor(ctx context.Context, ready *foundation) (vmruntime.HypervisorAsset, error) {
	if ready.isolation != microvm.IsolationGVisor {
		return vmruntime.ReleaseHypervisor(ready.release), nil
	}
	referenced, err := engine.ReferencedAssets(daemon.cfg.Runtime.DataDirectory)
	if err != nil {
		return vmruntime.HypervisorAsset{}, fmt.Errorf("list the engine files running workloads use: %w", err)
	}
	directory := filepath.Join(daemon.cfg.Machine.StateDirectory, gvisorDirectoryName)
	fetched, err := release.FetchGVisor(ctx, ready.release.Manifest.Architecture, directory, referenced)
	if err != nil {
		return vmruntime.HypervisorAsset{}, err
	}
	return vmruntime.GVisorHypervisor(fetched), nil
}

func (daemon *Daemon) offeredGPUs(ctx context.Context, isolation microvm.Isolation) ([]microvm.GPU, error) {
	if isolation == microvm.IsolationGVisor {
		return nil, nil
	}
	gpus, err := preflight.DetectGPUs(ctx, daemon.logger)
	if err != nil {
		return nil, fmt.Errorf("find this machine's GPUs: %w", err)
	}
	return gpus, nil
}

func (daemon *Daemon) prepareRuntime(ctx context.Context, prepared *services) error {
	runtimeConfig, vmRuntime := daemon.cfg.Runtime, prepared.runtime
	var err error
	prepared.localRuntimes = reconcile.NewLocalRuntimes()
	prepared.logs, err = logship.New(
		logship.Config{DataDirectory: runtimeConfig.DataDirectory},
		logship.Dependencies{Runtime: vmRuntime, Local: prepared.localRuntimes, Client: daemon.client},
	)
	if err != nil {
		return fmt.Errorf("initialize log shipping: %w", err)
	}
	prepared.podMetrics, err = podmetrics.New(podmetrics.Dependencies{Runtime: vmRuntime, Local: prepared.localRuntimes, Client: daemon.client})
	if err != nil {
		return fmt.Errorf("initialize pod metrics: %w", err)
	}
	if err := daemon.bindMachineNetwork(ctx, vmRuntime); err != nil {
		return err
	}
	prepared.metrics = telemetry.NewCollector(runtimeConfig.DataDirectory, vmRuntime, prepared.localRuntimes, prepared.presence)
	return nil
}

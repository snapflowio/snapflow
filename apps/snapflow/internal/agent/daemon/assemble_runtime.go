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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/agent/telemetry"
	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
)

const (
	templateCacheEntries = 64
	templateCacheBytes   = 128 << 30
	templateBuildLimit   = 4
)

func (daemon *Daemon) prepareRuntime(ctx context.Context, ready *foundation, prepared *services) error {
	runtimeConfig := daemon.cfg.Runtime
	buildLogs, err := telemetry.NewBuildLogStore(runtimeConfig.DataDirectory)
	if err != nil {
		return fmt.Errorf("initialize build log storage: %w", err)
	}
	gpus, machineInventory := probeMachine(ctx, daemon.logger)
	prepared.machineInventory = machineInventory
	sandboxRuntime, err := sandboxruntime.Open(ctx, sandboxruntime.Config{
		DataDir: runtimeConfig.DataDirectory, Release: ready.release,
		GuestRegistryURL:     ready.policy.GuestRegistryURL,
		DesktopEnabled:       ready.policy.DesktopEnabled,
		SerialConsoleEnabled: ready.policy.SerialConsoleEnabled,
		MachineServicePorts:  runtimeConfig.MachineServicePorts,
		TemplateCacheEntries: templateCacheEntries,
		TemplateCacheBytes:   templateCacheBytes,
		TemplateMaxUnusedAge: runtimeConfig.TemplateMaxUnusedAge,
		TemplateBuildLimit:   templateBuildLimit,
		TemplatePoolSize:     runtimeConfig.TemplatePoolSize,
		BuilderWorkspaceGiB:  runtimeConfig.BuilderWorkspaceGiB,
		NetworkPoolSize:      runtimeConfig.NetworkPoolSize,
		Offer: microvm.Offer{
			CPUVCPUs: runtimeConfig.OfferedVCPUs, MemoryGiB: runtimeConfig.OfferedMemoryGiB, DiskGiB: runtimeConfig.OfferedDiskGiB,
		},
		TrustedTransferOrigins: daemon.cfg.Profile.TrustedObjectStorageOrigins,
		TrustedRegistryHosts:   daemon.cfg.Profile.TrustedRegistryHosts,
		BuildLogPath:           buildLogs.Path,
		Preflight:              ready.preflight,
		GPUs:                   gpus,
		Logger:                 daemon.logger,
	})
	if err != nil {
		return fmt.Errorf("initialize microVM workload runtime: %w", err)
	}
	prepared.runtime, prepared.buildLogs = sandboxRuntime, buildLogs
	if err := daemon.bindMachineNetwork(ctx, sandboxRuntime); err != nil {
		return err
	}
	prepared.metrics = telemetry.NewCollector(runtimeConfig.DataDirectory, prepared.runtime)
	return nil
}

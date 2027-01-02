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
	"os"
	"slices"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	prepareGPUPhase            = "prepare_gpu_ms"
	prepareDiskPhase           = "prepare_disk_ms"
	prepareVolumesPhase        = "prepare_volumes_ms"
	preparePlatformPhase       = "prepare_platform_bundles_ms"
	prepareIdentityPhase       = "prepare_identity_ms"
	prepareNetworkPhase        = "prepare_network_ms"
	prepareEgressPhase         = "prepare_egress_ms"
	prepareConfigDrivePhase    = "prepare_config_drive_ms"
	prepareBootAssetsPhase     = "prepare_boot_assets_wait_ms"
	prepareMetadataCommitPhase = "prepare_metadata_commit_ms"
	instanceLogsDirectoryMode  = 0o755
)

type createSpec struct {
	request           microvm.CreateRequest
	records           []images.Record
	platform          imageref.Platform
	requiresSecretEnv bool
	options           createOptions
}

func (m *Manager) prepareCreate(ctx context.Context, spec createSpec, timer *vm.PhaseTimer) (instancestore.Record, vm.Assets, error) {
	assetsContext, cancelAssets := context.WithCancel(ctx)
	defer cancelAssets()
	type bootAssetsResult struct {
		assets vm.Assets
		err    error
	}
	assetsReady := make(chan bootAssetsResult, 1)
	go func() {
		assets, resolveErr := m.launcher.ResolveAssets(assetsContext)
		assetsReady <- bootAssetsResult{assets: assets, err: resolveErr}
	}()

	defer m.gpuAllocator.Finish(spec.request.ID)
	metadata, err := m.prepareInstance(ctx, spec, timer)
	if err != nil {
		cancelAssets()
		<-assetsReady
		return metadata, vm.Assets{}, m.releasePreparation(ctx, err, &metadata)
	}
	var assetsResult bootAssetsResult
	if err := timer.Time(prepareBootAssetsPhase, func() error {
		assetsResult = <-assetsReady
		return assetsResult.err
	}); err != nil {
		return metadata, vm.Assets{}, m.releasePreparation(ctx, fmt.Errorf("prepare microVM boot assets: %w", err), &metadata)
	}
	records.RecordAssets(&metadata, assetsResult.assets)
	if err := timer.Time(prepareMetadataCommitPhase, func() error {
		return m.writeInstance(metadata)
	}); err != nil {
		return metadata, vm.Assets{}, m.releasePreparation(ctx, err, &metadata)
	}
	return metadata, assetsResult.assets, nil
}

func (m *Manager) releasePreparation(ctx context.Context, cause error, metadata *instancestore.Record) error {
	err := cause
	if len(metadata.GPUAssignments) > 0 {
		err = errors.Join(err, annotate("release GPU lease after preparation failure", m.releaseGPUDevices(context.WithoutCancel(ctx), metadata)))
	}
	if len(records.MountedVolumes(metadata.VolumeAttachments)) > 0 {
		err = errors.Join(err, annotate("detach instance volumes after preparation failure", m.volumes.DetachAll(context.WithoutCancel(ctx), metadata.ID, records.MountedVolumes(metadata.VolumeAttachments))))
	}
	if instanceHasNetwork(*metadata) {
		err = errors.Join(err, annotate("release instance network after preparation failure", m.releaseNetwork(context.WithoutCancel(ctx), *metadata)))
	}
	return err
}

func (m *Manager) prepareInstance(ctx context.Context, spec createSpec, timer *vm.PhaseTimer) (instancestore.Record, error) {
	metadata := m.newInstanceMetadata(spec)
	if spec.request.GPUQuota > 0 {
		if err := timer.Time(prepareGPUPhase, func() error {
			return m.assignGPUs(ctx, &metadata, false)
		}); err != nil {
			return metadata, err
		}
	}
	for _, step := range m.instancePreparationSteps(ctx, spec, &metadata) {
		if err := timer.Time(step.phase, step.run); err != nil {
			return metadata, err
		}
	}
	return metadata, nil
}

type preparationStep struct {
	phase string
	run   func() error
}

func (m *Manager) newInstanceMetadata(spec createSpec) instancestore.Record {
	request := spec.request
	metadata := instancestore.NewRecord(request, spec.platform.String(), uuid.NewString())
	metadata.TemplateSeed = spec.options.templateSeed
	metadata.RequiresSecretEnv = spec.requiresSecretEnv
	metadata.ContainerImages = m.containerImageRecords(request.Pod, spec.records)
	m.assignInstancePaths(&metadata)
	metadata.VsockCID = vmsocket.GuestCID
	metadata.State = microvm.StateCreating
	metadata.RestartPolicy = m.instanceRestartPolicy(request)
	return metadata
}

func (m *Manager) instanceRestartPolicy(request microvm.CreateRequest) *microvm.RestartPolicy {
	if request.RestartPolicy == nil || !m.launcher.Features().MemoryKillEndsPod {
		return request.RestartPolicy
	}
	policy := *request.RestartPolicy
	policy.OnMemoryKill = slices.ContainsFunc(request.Pod.Containers, func(container microvm.ContainerSpec) bool {
		exitCode := guest.KilledExitCode
		return container.Workload.EffectiveRestartPolicy().ShouldRestart(guest.TerminationOOMKilled, &exitCode)
	})
	return &policy
}

func (m *Manager) assignInstancePaths(metadata *instancestore.Record) {
	metadata.OverlayDisk = m.paths.InstanceOverlay(metadata.ID)
	if slices.Contains(metadata.RawRequest.Capabilities, guest.FeatureDocker) {
		metadata.DockerDisk = m.paths.InstanceDockerDisk(metadata.ID)
	}
	metadata.ConfigDisk = m.paths.InstanceConfigDisk(metadata.ID)
	metadata.SocketPath, metadata.VsockSocket = m.launcher.SocketPaths(metadata.ID)
}

func (m *Manager) assignGPUs(ctx context.Context, metadata *instancestore.Record, resumes bool) error {
	gpuAssignments, err := m.gpuAllocator.Assign(ctx, gpu.AssignRequest{
		InstanceID: metadata.ID, Count: metadata.GPUQuota, Screen: metadata.RawRequest.ScreenGPU, Resumes: resumes,
	})
	if err != nil {
		return err
	}
	metadata.GPUAssignments = records.GPUAssignmentRecords(gpuAssignments)
	metadata.PCIDevices = gpu.DevicePaths(gpuAssignments)
	disk, err := m.gpuDrivers.Prepare(ctx, gpuAssignments)
	if err != nil {
		return errors.Join(err, m.releaseGPUDevices(context.WithoutCancel(ctx), metadata))
	}
	if disk != "" {
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, instancestore.Disk{Path: disk, Serial: guestconfig.GPUDriverDiskSerial, Format: vmm.DiskFormatEROFS, Readonly: true})
	}
	return nil
}

func (m *Manager) instancePreparationSteps(ctx context.Context, spec createSpec, metadata *instancestore.Record) []preparationStep {
	request := spec.request
	guestAssetPlatform := spec.platform.String()
	return []preparationStep{
		{phase: prepareDiskPhase, run: func() error {
			if err := os.MkdirAll(m.paths.InstanceLogsDir(request.ID), instanceLogsDirectoryMode); err != nil {
				return fmt.Errorf("create instance logs directory: %w", err)
			}
			return m.createWritableDisks(ctx, *metadata)
		}},
		{phase: prepareVolumesPhase, run: func() error {
			return m.prepareVolumeAttachments(ctx, metadata, request.Volumes)
		}},
		{phase: preparePlatformPhase, run: func() error {
			return m.preparePlatformBundles(ctx, metadata, guestAssetPlatform)
		}},
		{phase: prepareIdentityPhase, run: func() error {
			return records.InitializeIdentity(metadata)
		}},
		{phase: prepareNetworkPhase, run: func() error {
			return m.allocateInstanceNetwork(ctx, metadata)
		}},
		{phase: prepareEgressPhase, run: func() error {
			return m.applyInstanceEgressPolicy(ctx, *metadata)
		}},
		{phase: prepareConfigDrivePhase, run: func() error {
			return vmspec.WriteConfigDrive(records.VMSpec(*metadata), configDriveImages(spec.records))
		}},
	}
}

func (m *Manager) allocateInstanceNetwork(ctx context.Context, metadata *instancestore.Record) error {
	allocation, err := m.networks.Allocate(ctx, metadata.ID)
	if err != nil {
		return err
	}
	applyNetworkAllocation(metadata, allocation)
	return nil
}

func (m *Manager) applyInstanceEgressPolicy(ctx context.Context, metadata instancestore.Record) error {
	policy, err := instanceEgressPolicy(metadata)
	if err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationApplyEgress, "%w", err)
	}
	if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(metadata, policy)); err != nil {
		return fmt.Errorf("apply instance egress policy: %w", err)
	}
	return nil
}

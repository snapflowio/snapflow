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

package records

import (
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
)

func VMSpec(metadata instancestore.Record) vmspec.Spec {
	spec := vmspec.Spec{
		Identity: vmspec.Identity{
			GenerationID:            metadata.GenerationID,
			ControlAuthToken:        metadata.ControlAuthToken,
			RestoreControlAuthToken: metadata.RestoreControlAuthToken,
			GuestServiceTokens:      metadata.GuestServiceTokens,
		},
		ID:                  metadata.ID,
		Kind:                VMKind(metadata),
		Artifact:            metadata.Identity,
		Request:             metadata.RawRequest,
		CPUQuota:            metadata.CPUQuota,
		MemoryQuota:         metadata.MemoryQuota,
		VMMVersion:          metadata.VMMVersion,
		ImageDisks:          vmImageDisks(metadata.ContainerImages),
		OverlayDisk:         metadata.OverlayDisk,
		DockerDisk:          metadata.DockerDisk,
		ConfigDisk:          metadata.ConfigDisk,
		AdditionalDisks:     vmDisks(metadata.AdditionalDisks),
		Network:             (*addressing.Allocation)(metadata.Network),
		PCIDevices:          metadata.PCIDevices,
		SocketPath:          metadata.SocketPath,
		VsockSocket:         metadata.VsockSocket,
		VsockCID:            metadata.VsockCID,
		GuestServices:       metadata.GuestServices,
		RequiresSecretEnv:   metadata.RequiresSecretEnv,
		TemplateSeed:        metadata.TemplateSeed,
		Housekeeping:        metadata.Housekeeping,
		TemplateKey:         metadata.TemplateKey,
		WorkloadInitialized: metadata.WorkloadInitialized,
	}
	if metadata.GPUQuota > 0 {
		spec.GPUConnection = gpu.Connection
	}
	for _, volume := range metadata.VolumeAttachments {
		spec.Volumes = append(spec.Volumes, vmspec.Volume{MountPath: volume.MountPath, Subpath: volume.Subpath, ReadOnly: volume.ReadOnly})
	}
	for _, bundle := range metadata.PlatformBundles {
		spec.PlatformBundles = append(spec.PlatformBundles, guestconfig.PlatformBundle{
			Name: bundle.Name, Version: bundle.Version, ReleaseDigest: bundle.ReleaseDigest,
			Required: bundle.Required, Reference: bundle.Reference,
			Digest: bundle.Digest, Platform: bundle.Platform, Serial: bundle.Serial,
			Filesystem: bundle.Filesystem, MountPath: bundle.MountPath,
			Capabilities: append([]guest.Feature(nil), bundle.Capabilities...),
			Components:   append([]guest.Manifest(nil), bundle.Components...),
		})
	}
	return spec
}

func VMKind(metadata instancestore.Record) vmspec.Kind {
	switch {
	case metadata.FilesystemMaintenance != "":
		return vmspec.KindFilesystemMaintainer
	case metadata.ImageExportSource != "":
		return vmspec.KindImageExporter
	case metadata.BuildTenant != "":
		return vmspec.KindBuilder
	default:
		return vmspec.KindWorkload
	}
}

func RecordedAssets(metadata instancestore.Record) vm.Assets {
	return vm.Assets{
		HypervisorBinary: metadata.HypervisorBin,
		KernelPath:       metadata.KernelPath,
		InitrdPath:       metadata.InitrdPath,
	}
}

func RecordAssets(metadata *instancestore.Record, assets vm.Assets) {
	metadata.HypervisorBin = assets.HypervisorBinary
	metadata.KernelPath = assets.KernelPath
	metadata.InitrdPath = assets.InitrdPath
}

func InitializeIdentity(metadata *instancestore.Record) error {
	identity, err := vmspec.NewIdentity(metadata.GuestServices)
	if err != nil {
		return err
	}
	RecordIdentity(metadata, identity)
	return nil
}

func RecordIdentity(metadata *instancestore.Record, identity vmspec.Identity) {
	metadata.GenerationID = identity.GenerationID
	metadata.ControlAuthToken = identity.ControlAuthToken
	metadata.RestoreControlAuthToken = identity.RestoreControlAuthToken
	metadata.GuestServiceTokens = identity.GuestServiceTokens
}

func vmImageDisks(containerImages []instancestore.ContainerImage) []string {
	references := make([]string, len(containerImages))
	for position, image := range containerImages {
		references[position] = image.Image
	}
	disks := make([]string, 0, len(containerImages))
	for position, index := range microvm.ImageDiskIndexes(references) {
		if index == len(disks) {
			disks = append(disks, containerImages[position].Disk)
		}
	}
	return disks
}

func ControlPlaneManaged(metadata instancestore.Record) bool {
	return !metadata.TemplateSeed && !VMKind(metadata).Internal()
}

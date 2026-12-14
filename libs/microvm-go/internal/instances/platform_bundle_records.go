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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

func (m *Manager) preparePlatformBundles(ctx context.Context, metadata *instancestore.Record, platform string) error {
	disks, err := m.images.ResolveBundles(ctx, metadata.RawRequest.Capabilities, platform)
	if err != nil {
		return err
	}
	for _, disk := range disks {
		bundle := disk.Bundle
		device, err := vm.VirtioBlockDevice(len(metadata.AdditionalDisks) + vm.ReservedVirtioDisks)
		if err != nil {
			return fmt.Errorf("assign platform bundle %q device: %w", bundle.Name, err)
		}
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, instancestore.Disk{Path: disk.Path, Readonly: true})
		metadata.PlatformBundles = append(metadata.PlatformBundles, instancestore.PlatformBundle{
			Name: bundle.Name, Version: bundle.Version, ReleaseDigest: bundle.ReleaseDigest,
			Required:  bundle.Required,
			Reference: disk.Record.DigestReference(),
			Digest:    disk.Record.Digest, Platform: disk.Record.Platform, DiskPath: disk.Path,
			Device: device, Filesystem: guest.FilesystemEROFS, MountPath: bundle.MountPath,
			Capabilities: append([]guest.SandboxCapability(nil), bundle.Capabilities...),
			Components:   append([]guest.Manifest(nil), bundle.Components...),
		})
		for _, component := range bundle.Components {
			metadata.GuestServices = append(metadata.GuestServices, component.Services...)
		}
	}
	return nil
}

func (m *Manager) ensurePersistedPlatformBundles(ctx context.Context, metadata instancestore.Record) error {
	capabilities, err := guest.NormalizeSandboxCapabilities(metadata.RawRequest.Capabilities)
	if err != nil {
		return images.BundleSelectionError(err)
	}
	selected, err := m.images.SelectBundles(capabilities)
	if err != nil {
		return images.BundleSelectionError(err)
	}
	if len(metadata.PlatformBundles) == 0 {
		if len(selected) == 0 {
			return nil
		}
		return microvm.WithCause(
			microvm.CodePlatformBundleNotConfigured,
			images.OperationPrepareBundle,
			"sandbox platform bundle metadata is missing",
			guest.ErrBundleNotConfigured,
		)
	}
	if len(selected) != len(metadata.PlatformBundles) {
		return images.BundleContractError(fmt.Errorf("persisted platform artifact count %d does not match selected count %d", len(metadata.PlatformBundles), len(selected)))
	}
	if len(metadata.AdditionalDisks) != len(metadata.VolumeAttachments)+len(metadata.PlatformBundles) {
		return images.BundleContractError(errors.New("persisted platform disk ordering is invalid"))
	}
	for index, persisted := range metadata.PlatformBundles {
		if err := m.verifyPersistedPlatformBundle(ctx, metadata, index, persisted, selected[index]); err != nil {
			return err
		}
	}
	return nil
}

func (m *Manager) verifyPersistedPlatformBundle(
	ctx context.Context,
	metadata instancestore.Record,
	index int,
	persisted instancestore.PlatformBundle,
	selected guest.Bundle,
) error {
	if persisted.Name != selected.Name {
		return images.BundleContractError(fmt.Errorf("persisted platform artifact %d is %q, selected %q", index, persisted.Name, selected.Name))
	}
	persistedBundle := guest.Bundle{
		Name: persisted.Name, Version: persisted.Version, ReleaseDigest: persisted.ReleaseDigest,
		Required:     persisted.Required,
		Image:        persisted.Reference,
		Capabilities: append([]guest.SandboxCapability(nil), persisted.Capabilities...),
		MountPath:    persisted.MountPath,
		Components:   append([]guest.Manifest(nil), persisted.Components...),
	}
	if err := persistedBundle.Validate(); err != nil {
		return images.BundleContractError(err)
	}
	if err := verifyPlatformBundleAttachment(metadata, index, persisted); err != nil {
		return err
	}
	return m.images.VerifyBundle(ctx, persistedBundle, persisted.Platform, persisted.DiskPath, persisted.Digest)
}

func verifyPlatformBundleAttachment(metadata instancestore.Record, index int, persisted instancestore.PlatformBundle) error {
	expectedDevice, err := vm.VirtioBlockDevice(len(metadata.VolumeAttachments) + index + vm.ReservedVirtioDisks)
	if err != nil {
		return images.BundleContractError(err)
	}
	if persisted.Device != expectedDevice || persisted.Filesystem == "" {
		return images.BundleContractError(fmt.Errorf("persisted platform mount contract for %q is invalid", persisted.Name))
	}
	platformDisk := metadata.AdditionalDisks[len(metadata.VolumeAttachments)+index]
	if platformDisk.Path != persisted.DiskPath || !platformDisk.Readonly {
		return images.BundleContractError(fmt.Errorf("persisted platform disk attachment for %q is invalid", persisted.Name))
	}
	return nil
}

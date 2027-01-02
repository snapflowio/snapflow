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
	"slices"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

func (m *Manager) preparePlatformBundles(ctx context.Context, metadata *instancestore.Record, platform string) error {
	disks, err := m.images.ResolveBundles(ctx, metadata.RawRequest.Capabilities, platform)
	if err != nil {
		return err
	}
	attachPlatformBundles(metadata, disks)
	return nil
}

func (m *Manager) refreshPlatformBundles(ctx context.Context, metadata *instancestore.Record) error {
	disks, err := m.images.ResolveBundles(ctx, metadata.RawRequest.Capabilities, imageref.MachinePlatform().String())
	if err != nil {
		return err
	}
	if slices.EqualFunc(metadata.PlatformBundles, disks, func(persisted instancestore.PlatformBundle, disk images.BundleDisk) bool {
		return persisted.Name == disk.Bundle.Name && persisted.Digest == disk.Record.Digest
	}) {
		return m.ensurePersistedPlatformBundles(ctx, *metadata)
	}
	metadata.AdditionalDisks = slices.DeleteFunc(slices.Clone(metadata.AdditionalDisks), func(disk instancestore.Disk) bool {
		return slices.ContainsFunc(metadata.PlatformBundles, func(bundle instancestore.PlatformBundle) bool {
			return bundle.Serial == disk.Serial
		})
	})
	metadata.PlatformBundles = nil
	metadata.GuestServices = nil
	attachPlatformBundles(metadata, disks)
	return records.InitializeIdentity(metadata)
}

func attachPlatformBundles(metadata *instancestore.Record, disks []images.BundleDisk) {
	for _, disk := range disks {
		bundle := disk.Bundle
		serial := guestconfig.BundleDiskSerial(len(metadata.PlatformBundles))
		metadata.AdditionalDisks = append(metadata.AdditionalDisks, instancestore.Disk{Path: disk.Path, Serial: serial, Format: vmm.DiskFormatEROFS, Readonly: true})
		metadata.PlatformBundles = append(metadata.PlatformBundles, instancestore.PlatformBundle{
			Name: bundle.Name, Version: bundle.Version, ReleaseDigest: bundle.ReleaseDigest,
			Required:  bundle.Required,
			Reference: disk.Record.DigestReference(),
			Digest:    disk.Record.Digest, Platform: disk.Record.Platform, DiskPath: disk.Path,
			Serial: serial, Filesystem: guest.FilesystemEROFS, MountPath: bundle.MountPath,
			Capabilities: append([]guest.Feature(nil), bundle.Capabilities...),
			Components:   append([]guest.Manifest(nil), bundle.Components...),
		})
		for _, component := range bundle.Components {
			metadata.GuestServices = append(metadata.GuestServices, component.Services...)
		}
	}
}

func (m *Manager) ensurePersistedPlatformBundles(ctx context.Context, metadata instancestore.Record) error {
	capabilities, err := guest.NormalizeFeatures(metadata.RawRequest.Capabilities)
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
			imageref.OperationPrepareBundle,
			"sandbox platform bundle metadata is missing",
			guest.ErrBundleNotConfigured,
		)
	}
	if len(selected) != len(metadata.PlatformBundles) {
		return images.BundleContractError(fmt.Errorf("persisted platform artifact count %d does not match selected count %d", len(metadata.PlatformBundles), len(selected)))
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
		Capabilities: append([]guest.Feature(nil), persisted.Capabilities...),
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
	if persisted.Serial != guestconfig.BundleDiskSerial(index) || persisted.Filesystem == "" {
		return images.BundleContractError(fmt.Errorf("persisted platform mount contract for %q is invalid", persisted.Name))
	}
	platformDisk, found := additionalDisk(metadata, persisted.Serial)
	if !found || platformDisk.Path != persisted.DiskPath || !platformDisk.Readonly {
		return images.BundleContractError(fmt.Errorf("persisted platform disk attachment for %q is invalid", persisted.Name))
	}
	return nil
}

func additionalDisk(metadata instancestore.Record, serial string) (instancestore.Disk, bool) {
	for _, disk := range metadata.AdditionalDisks {
		if disk.Serial == serial {
			return disk, true
		}
	}
	return instancestore.Disk{}, false
}

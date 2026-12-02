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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"

	"github.com/snapflowio/microvm-go/internal/configdrive"
	"github.com/snapflowio/microvm-go/internal/forkvm"
	"github.com/snapflowio/microvm-go/internal/rootfsexport"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/types"
)

const (
	imageExportDiskPrefix           = "image-export-disk:"
	imageExportCompressionSlackBits = 10
	imageExportArchiveSlack         = 16 << 20
)

type imageExportDisk struct {
	reservation *resourceReservation
}

func (disk *imageExportDisk) Finish() {
	if disk.reservation != nil {
		disk.reservation.Finish()
	}
}

func isImageExporter(metadata state.InstanceMetadata) bool {
	return metadata.ImageExportSource != ""
}

func (b *Backend) archiveRootfsInVM(
	ctx context.Context,
	source state.InstanceMetadata,
	destination io.Writer,
	disk *imageExportDisk,
) (rootfsexport.Archive, error) {
	overlay, err := os.Stat(source.OverlayDisk)
	if err != nil {
		return rootfsexport.Archive{}, fmt.Errorf("inspect the overlay disk to export: %w", err)
	}
	overlayGiB := bytesToGiBCeil(overlay.Size())
	var archive rootfsexport.Archive
	err = b.runUtilityVM(ctx, utilityVMSpec{
		diskGiB: overlayGiB,
		prepare: func(id string) (state.InstanceMetadata, error) {
			return b.prepareImageExporter(ctx, id, source, overlayGiB)
		},
		use: func(metadata state.InstanceMetadata) error {
			conn, err := b.dialUtilityVM(ctx, metadata, rootfsexport.Port)
			if err != nil {
				return err
			}
			received, receiveErr := rootfsexport.Receive(ctx, conn, destination, func(contentBytes int64) (int64, error) {
				return b.reserveImageExportDisk(ctx, metadata.ID, contentBytes, disk)
			})
			if err := errors.Join(receiveErr, conn.Close()); err != nil {
				return fmt.Errorf("receive root filesystem from the image exporter: %w%s", err, b.guestConsoleExcerpt(metadata.ID))
			}
			archive = received
			return nil
		},
	})
	return archive, err
}

func (b *Backend) reserveImageExportDisk(ctx context.Context, exporterID string, contentBytes int64, disk *imageExportDisk) (int64, error) {
	limit := contentBytes + contentBytes>>imageExportCompressionSlackBits + imageExportArchiveSlack
	reservation, err := b.reserveResources(ctx, imageExportDiskPrefix+exporterID, requestedResources(0, 0, bytesToGiBCeil(limit), 0))
	if err != nil {
		return 0, fmt.Errorf("reserve disk for the %d-byte root filesystem export: %w", contentBytes, err)
	}
	disk.reservation = reservation
	return limit, nil
}

func (b *Backend) prepareImageExporter(ctx context.Context, id string, source state.InstanceMetadata, overlayGiB int64) (state.InstanceMetadata, error) {
	metadata, err := b.newUtilityMetadata(ctx, id, types.CreateRequest{Image: source.Image, Platform: source.Platform}, source.Hypervisor)
	if err != nil {
		return state.InstanceMetadata{}, err
	}
	metadata.ImageExportSource = source.ID
	metadata.ResolvedImage = source.ResolvedImage
	metadata.RootfsDisk = source.RootfsDisk
	metadata.OverlayDisk = b.paths.InstanceOverlay(id)
	metadata.AdditionalDiskQuota = overlayGiB
	if err := forkvm.CopyFile(ctx, source.OverlayDisk, metadata.OverlayDisk); err != nil {
		return state.InstanceMetadata{}, fmt.Errorf("clone overlay disk for the image exporter: %w", err)
	}
	if err := b.writeUtilityConfig(metadata, configdrive.InitModeImageExport); err != nil {
		return state.InstanceMetadata{}, err
	}
	return metadata, nil
}

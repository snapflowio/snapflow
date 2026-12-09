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
	"io"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/filecopy"
	"github.com/snapflowio/microvm-go/internal/guestconfig"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/rootfsexport"
)

const (
	imageExportDiskPrefix    = "image-export-disk:"
	exportSnapshotDiskPrefix = "image-export-snapshot:"
	exportSnapshotName       = "portable-export"
	exportResumeTimeout      = 30 * time.Second
)

type exportCapture struct {
	metadata instancestore.Record
	record   images.Record
	release  func() error
}

func (m *Manager) ExportImage(ctx context.Context, instanceID string, request microvm.ExportImageRequest) (result microvm.ImageInfo, returnErr error) {
	if request.Registry == nil {
		return microvm.ImageInfo{}, microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationExportImage,
			"export registry is required",
		)
	}
	reference, err := images.ParseExportReference(request.Reference)
	if err != nil {
		return microvm.ImageInfo{}, microvm.Errorf(microvm.CodeInvalidRequest, operationExportImage, "%w", err)
	}
	capture, err := m.captureInstanceForExport(ctx, instanceID, request.Source)
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	defer func() {
		if releaseErr := capture.release(); releaseErr != nil {
			returnErr = errors.Join(returnErr, releaseErr)
		}
	}()
	exportDisk := &imageExportDisk{}
	defer exportDisk.Finish()
	workDir, err := m.images.ExportWorkspace(instanceID)
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	defer func() {
		if cleanupErr := os.RemoveAll(workDir); cleanupErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("remove image export workspace %s: %w", workDir, cleanupErr))
		}
	}()

	if capture.metadata.RootfsDisk == "" || capture.metadata.OverlayDisk == "" {
		return microvm.ImageInfo{}, errors.New("export stopped instance root filesystem: instance disks are not available for backup export")
	}
	overrides := images.ExportOverrides{Entrypoint: capture.metadata.Entrypoint, Env: capture.metadata.Env}
	image, err := images.BuildExported(ctx, capture.record, overrides, workDir, func(ctx context.Context, destination io.Writer) (rootfsexport.Archive, error) {
		return m.archiveRootfsInVM(ctx, capture.metadata, destination, exportDisk)
	})
	if err != nil {
		return microvm.ImageInfo{}, fmt.Errorf("export stopped instance root filesystem: %w", err)
	}
	return m.images.PushExported(ctx, image, reference, request.Registry)
}

func (m *Manager) captureInstanceForExport(ctx context.Context, instanceID string, source microvm.ExportSource) (exportCapture, error) {
	guard, err := m.lockInstanceMutation(ctx, instanceID)
	if err != nil {
		return exportCapture{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return exportCapture{}, err
	}
	if err := validateRequestedTransition(transitionExportImage, metadata.State); err != nil {
		return exportCapture{}, err
	}
	if strings.TrimSpace(metadata.ResolvedImage) == "" {
		return exportCapture{}, fmt.Errorf("instance %s has no resolved source image", instanceID)
	}
	record, err := m.images.ReadReference(metadata.ResolvedImage)
	if err != nil {
		return exportCapture{}, fmt.Errorf("read source image metadata: %w", err)
	}
	exportMetadata, release, err := m.exportImageMetadata(ctx, metadata, source)
	if err != nil {
		return exportCapture{}, err
	}
	return exportCapture{metadata: exportMetadata, record: record, release: release}, nil
}

func (m *Manager) exportImageMetadata(
	ctx context.Context,
	metadata instancestore.Record,
	source microvm.ExportSource,
) (instancestore.Record, func() error, error) {
	if source == "" {
		source = microvm.ExportStopped
	}
	switch source {
	case microvm.ExportStopped:
		if metadata.State != microvm.StateStopped {
			return instancestore.Record{}, nil, microvm.Errorf(
				microvm.CodeInvalidState,
				operationExportImage,
				"stopped image export requires a stopped instance",
			)
		}
		return m.captureStoppedExportMetadata(ctx, metadata)
	case microvm.ExportQuiesced:
		if metadata.State == microvm.StateStopped {
			return m.captureStoppedExportMetadata(ctx, metadata)
		}
		if metadata.State != microvm.StateStarted || !m.launcher.VM(vmSpec(metadata)).Running(ctx) {
			return instancestore.Record{}, nil, microvm.Errorf(
				microvm.CodeInvalidState,
				operationExportImage,
				"quiesced image export requires a running or stopped instance",
			)
		}
		if metadata.GPUQuota > 0 || len(metadata.GPUAssignments) > 0 {
			return instancestore.Record{}, nil, microvm.Errorf(
				microvm.CodeInvalidRequest,
				operationExportImage,
				"quiesced image export does not support an attached GPU",
			)
		}
		return m.captureQuiescedExportMetadata(ctx, metadata)
	default:
		return instancestore.Record{}, nil, microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationExportImage,
			"unsupported export image source %q",
			source,
		)
	}
}

func (m *Manager) captureQuiescedExportMetadata(
	ctx context.Context,
	metadata instancestore.Record,
) (instancestore.Record, func() error, error) {
	snapshotID := uuid.NewString()
	reservation, err := m.reserveExportSnapshotDisk(ctx, snapshotID, metadata)
	if err != nil {
		return instancestore.Record{}, nil, err
	}
	defer reservation.Finish()
	if err := m.quiesceGuestForSnapshot(ctx, &metadata); err != nil {
		return instancestore.Record{}, nil, err
	}
	if err := m.launcher.VM(vmSpec(metadata)).Pause(ctx); err != nil {
		recoveryErr := m.recoverQuiescedSnapshotSource(context.WithoutCancel(ctx), &metadata)
		return instancestore.Record{}, nil, errors.Join(err, recoveryErr)
	}
	if err := m.persistSnapshotPause(&metadata); err != nil {
		resumeErr := m.resumeSnapshotSource(context.WithoutCancel(ctx), &metadata)
		return instancestore.Record{}, nil, errors.Join(err, resumeErr)
	}

	snapshotErr := m.createExportSnapshot(ctx, snapshotID, metadata)
	resumeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), exportResumeTimeout)
	resumeErr := m.resumeSnapshotSource(resumeCtx, &metadata)
	cancel()
	if snapshotErr != nil || resumeErr != nil {
		cleanupErr := m.deleteTemporaryExportSnapshot(snapshotID)
		return instancestore.Record{}, nil, errors.Join(snapshotErr, resumeErr, cleanupErr)
	}

	return m.temporaryExportMetadata(metadata, snapshotID)
}

func (m *Manager) captureStoppedExportMetadata(
	ctx context.Context,
	metadata instancestore.Record,
) (instancestore.Record, func() error, error) {
	snapshotID := uuid.NewString()
	reservation, err := m.reserveExportSnapshotDisk(ctx, snapshotID, metadata)
	if err != nil {
		return instancestore.Record{}, nil, err
	}
	defer reservation.Finish()
	if err := m.createExportSnapshot(ctx, snapshotID, metadata); err != nil {
		return instancestore.Record{}, nil, errors.Join(err, m.deleteTemporaryExportSnapshot(snapshotID))
	}
	return m.temporaryExportMetadata(metadata, snapshotID)
}

func (m *Manager) reserveExportSnapshotDisk(ctx context.Context, snapshotID string, metadata instancestore.Record) (*admission.Reservation, error) {
	overlay, err := os.Stat(metadata.OverlayDisk)
	if err != nil {
		return nil, fmt.Errorf("inspect the overlay disk to capture: %w", err)
	}
	reservation, err := m.templates.ReserveDisk(ctx, exportSnapshotDiskPrefix+snapshotID, admission.Footprint(0, 0, admission.DiskGiB(overlay.Size()), 0))
	if err != nil {
		return nil, fmt.Errorf("reserve disk for the export snapshot: %w", err)
	}
	return reservation, nil
}

func (m *Manager) createExportSnapshot(ctx context.Context, snapshotID string, metadata instancestore.Record) error {
	if _, err := m.snapshots.Store().CreateStoppedWithID(ctx, snapshotID, metadata, exportSnapshotName); err != nil {
		return err
	}
	if err := m.admission.SampleDisk(); err != nil {
		m.logger.WarnContext(ctx, "could not resample machine disk usage after the export snapshot", "error", err)
	}
	return nil
}

func (m *Manager) temporaryExportMetadata(
	metadata instancestore.Record,
	snapshotID string,
) (instancestore.Record, func() error, error) {
	exportMetadata := metadata
	exportMetadata.OverlayDisk = m.snapshots.Store().PayloadOverlay(snapshotID)
	cleanup := func() error {
		return m.deleteTemporaryExportSnapshot(snapshotID)
	}
	return exportMetadata, cleanup, nil
}

func (m *Manager) deleteTemporaryExportSnapshot(snapshotID string) error {
	err := m.snapshots.Store().Delete(snapshotID)
	if err == nil || errors.Is(err, microvm.ErrNotFound) {
		return nil
	}
	return fmt.Errorf("delete temporary export snapshot %s: %w", snapshotID, err)
}

type imageExportDisk struct {
	reservation *admission.Reservation
}

func (disk *imageExportDisk) Finish() {
	if disk.reservation != nil {
		disk.reservation.Finish()
	}
}

func (m *Manager) archiveRootfsInVM(
	ctx context.Context,
	source instancestore.Record,
	destination io.Writer,
	disk *imageExportDisk,
) (rootfsexport.Archive, error) {
	overlay, err := os.Stat(source.OverlayDisk)
	if err != nil {
		return rootfsexport.Archive{}, fmt.Errorf("inspect the overlay disk to export: %w", err)
	}
	overlayGiB := admission.DiskGiB(overlay.Size())
	var archive rootfsexport.Archive
	err = m.runUtilityVM(ctx, utilityRun{
		diskGiB: overlayGiB,
		prepare: func(id string) (instancestore.Record, error) {
			return m.prepareImageExporter(ctx, id, source, overlayGiB)
		},
		use: func(metadata instancestore.Record) error {
			utility := m.launcher.VM(vmSpec(metadata))
			conn, err := utility.Dial(ctx, rootfsexport.Port)
			if err != nil {
				return err
			}
			received, receiveErr := rootfsexport.Receive(ctx, m.logger, conn, destination, func(contentBytes int64) (int64, error) {
				return m.reserveImageExportDisk(ctx, metadata.ID, contentBytes, disk)
			})
			if err := errors.Join(receiveErr, conn.Close()); err != nil {
				return utility.WithGuestConsole(ctx, fmt.Errorf("receive root filesystem from the image exporter: %w", err))
			}
			archive = received
			return nil
		},
	})
	return archive, err
}

func (m *Manager) reserveImageExportDisk(ctx context.Context, exporterID string, contentBytes int64, disk *imageExportDisk) (int64, error) {
	limit := images.ExportArchiveLimit(contentBytes)
	reservation, err := m.templates.ReserveDisk(ctx, imageExportDiskPrefix+exporterID, admission.Footprint(0, 0, admission.DiskGiB(limit), 0))
	if err != nil {
		return 0, fmt.Errorf("reserve disk for the %d-byte root filesystem export: %w", contentBytes, err)
	}
	disk.reservation = reservation
	return limit, nil
}

func (m *Manager) prepareImageExporter(ctx context.Context, id string, source instancestore.Record, overlayGiB int64) (instancestore.Record, error) {
	platform, err := images.ResolvePlatform(source.Platform)
	if err != nil {
		return instancestore.Record{}, err
	}
	metadata, err := m.newUtilityRecord(ctx, id, platform.String(), microvm.CreateRequest{Image: source.Image, Platform: source.Platform})
	if err != nil {
		return instancestore.Record{}, err
	}
	metadata.ImageExportSource = source.ID
	metadata.ResolvedImage = source.ResolvedImage
	metadata.RootfsDisk = source.RootfsDisk
	metadata.OverlayDisk = m.paths.InstanceOverlay(id)
	metadata.AdditionalDiskQuota = overlayGiB
	if err := moveExportOverlay(ctx, source.OverlayDisk, metadata.OverlayDisk); err != nil {
		return instancestore.Record{}, fmt.Errorf("move overlay disk to the image exporter: %w", err)
	}
	if err := m.writeUtilityConfig(metadata, guestconfig.InitModeImageExport); err != nil {
		return instancestore.Record{}, err
	}
	return metadata, nil
}

func moveExportOverlay(ctx context.Context, captured, target string) error {
	renameErr := os.Rename(captured, target)
	if renameErr == nil {
		return nil
	}
	if err := filecopy.File(ctx, captured, target); err != nil {
		return errors.Join(renameErr, err)
	}
	return nil
}

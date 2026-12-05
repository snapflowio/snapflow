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
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/imagecache"
	"github.com/snapflowio/microvm-go/internal/lifecycle"
	"github.com/snapflowio/microvm-go/internal/rootfsexport"
	"github.com/snapflowio/microvm-go/internal/snapshot"
	"github.com/snapflowio/microvm-go/internal/state"
)

const (
	imageExportDirectoryMode = 0o755
	exportResumeTimeout      = 30 * time.Second
)

type exportCapture struct {
	metadata state.InstanceMetadata
	record   imagecache.ImageRecord
	release  func() error
}

func (b *Backend) ExportInstanceImage(ctx context.Context, instanceID string, request microvm.ExportImageRequest) (result microvm.ImageInfo, returnErr error) {
	if request.Registry == nil {
		return microvm.ImageInfo{}, microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationExportImage,
			"export registry is required",
		)
	}
	reference, err := exportImageReference(request)
	if err != nil {
		return microvm.ImageInfo{}, microvm.Errorf(microvm.CodeInvalidRequest, operationExportImage, "%w", err)
	}
	capture, err := b.captureInstanceForExport(ctx, instanceID, request.Source)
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
	workDir, err := b.createImageExportWorkspace(instanceID)
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	defer func() {
		if cleanupErr := os.RemoveAll(workDir); cleanupErr != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("remove image export workspace %s: %w", workDir, cleanupErr))
		}
	}()

	image, err := snapshot.ExportStoppedImage(ctx, capture.metadata, capture.record, workDir, func(
		ctx context.Context,
		source state.InstanceMetadata,
		destination io.Writer,
	) (rootfsexport.Archive, error) {
		return b.archiveRootfsInVM(ctx, source, destination, exportDisk)
	})
	if err != nil {
		return microvm.ImageInfo{}, fmt.Errorf("export stopped instance root filesystem: %w", err)
	}
	return b.pushExportedImage(ctx, image, reference, request.Registry)
}

func (b *Backend) captureInstanceForExport(ctx context.Context, instanceID string, source microvm.ExportSource) (exportCapture, error) {
	guard, err := b.lockInstanceMutation(ctx, instanceID)
	if err != nil {
		return exportCapture{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := b.readInstance(instanceID)
	if err != nil {
		return exportCapture{}, err
	}
	if err := validateRequestedTransition(lifecycle.OperationExportImage, metadata.State); err != nil {
		return exportCapture{}, err
	}
	if strings.TrimSpace(metadata.ResolvedImage) == "" {
		return exportCapture{}, fmt.Errorf("instance %s has no resolved source image", instanceID)
	}
	record, err := b.images.ReadReference(metadata.ResolvedImage)
	if err != nil {
		return exportCapture{}, fmt.Errorf("read source image metadata: %w", err)
	}
	exportMetadata, release, err := b.exportImageMetadata(ctx, metadata, source)
	if err != nil {
		return exportCapture{}, err
	}
	return exportCapture{metadata: exportMetadata, record: record, release: release}, nil
}

func (b *Backend) createImageExportWorkspace(instanceID string) (string, error) {
	if err := os.MkdirAll(b.paths.SystemBuildsDir(), imageExportDirectoryMode); err != nil {
		return "", fmt.Errorf("create image export directory: %w", err)
	}
	workDir, err := os.MkdirTemp(b.paths.SystemBuildsDir(), "export-"+instanceID+"-*")
	if err != nil {
		return "", fmt.Errorf("create image export workspace: %w", err)
	}
	return workDir, nil
}

func (b *Backend) pushExportedImage(ctx context.Context, image imagecache.Image, reference imagecache.ImageRef, registry *microvm.Registry) (microvm.ImageInfo, error) {
	if err := b.images.Push(ctx, image, reference.String(), registry); err != nil {
		return microvm.ImageInfo{}, err
	}
	imageMetadata, err := imagecache.MetadataFromImage(reference.String(), reference.Repository(), image)
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	return microvm.ImageInfo{
		Reference:  imageMetadata.Reference,
		Repository: imageMetadata.Repository,
		Digest:     imageMetadata.Digest,
		Platform:   imageMetadata.Platform.String(),
		Entrypoint: append([]string(nil), imageMetadata.Entrypoint...),
		Command:    append([]string(nil), imageMetadata.Cmd...),
		SizeBytes:  imageMetadata.SizeBytes,
	}, nil
}

func exportImageReference(request microvm.ExportImageRequest) (imagecache.ImageRef, error) {
	reference := strings.TrimSpace(request.Reference)
	if reference == "" {
		return imagecache.ImageRef{}, errors.New("export reference is required")
	}
	parsed, err := imagecache.ParseImageRef(reference)
	if err != nil {
		return imagecache.ImageRef{}, fmt.Errorf("validate export reference: %w", err)
	}
	if parsed.IsDigest() {
		return imagecache.ImageRef{}, errors.New("export reference must use a tag")
	}
	return parsed, nil
}

func (b *Backend) exportImageMetadata(
	ctx context.Context,
	metadata state.InstanceMetadata,
	source microvm.ExportSource,
) (state.InstanceMetadata, func() error, error) {
	if source == "" {
		source = microvm.ExportStopped
	}
	switch source {
	case microvm.ExportStopped:
		if metadata.State != microvm.StateStopped {
			return state.InstanceMetadata{}, nil, microvm.Errorf(
				microvm.CodeInvalidState,
				operationExportImage,
				"stopped image export requires a stopped instance",
			)
		}
		return b.captureStoppedExportMetadata(ctx, metadata)
	case microvm.ExportQuiesced:
		if metadata.State == microvm.StateStopped {
			return b.captureStoppedExportMetadata(ctx, metadata)
		}
		if metadata.State != microvm.StateStarted || !b.processRunning(ctx, metadata) {
			return state.InstanceMetadata{}, nil, microvm.Errorf(
				microvm.CodeInvalidState,
				operationExportImage,
				"quiesced image export requires a running or stopped instance",
			)
		}
		if metadata.GPUQuota > 0 || len(metadata.GPUAssignments) > 0 {
			return state.InstanceMetadata{}, nil, microvm.Errorf(
				microvm.CodeInvalidRequest,
				operationExportImage,
				"quiesced image export does not support an attached GPU",
			)
		}
		return b.captureQuiescedExportMetadata(ctx, metadata)
	default:
		return state.InstanceMetadata{}, nil, microvm.Errorf(
			microvm.CodeInvalidRequest,
			operationExportImage,
			"unsupported export image source %q",
			source,
		)
	}
}

func (b *Backend) captureQuiescedExportMetadata(
	ctx context.Context,
	metadata state.InstanceMetadata,
) (state.InstanceMetadata, func() error, error) {
	if err := b.quiesceGuestForSnapshot(ctx, &metadata); err != nil {
		return state.InstanceMetadata{}, nil, err
	}
	if err := b.pauseVM(ctx, metadata); err != nil {
		recoveryErr := b.recoverQuiescedSnapshotSource(context.WithoutCancel(ctx), &metadata)
		return state.InstanceMetadata{}, nil, errors.Join(err, recoveryErr)
	}
	if err := b.persistSnapshotPause(&metadata); err != nil {
		resumeErr := b.resumeSnapshotSource(context.WithoutCancel(ctx), &metadata)
		return state.InstanceMetadata{}, nil, errors.Join(err, resumeErr)
	}

	snapshotID := uuid.NewString()
	_, snapshotErr := b.snapshots.CreateStoppedWithID(ctx, snapshotID, metadata, "portable-export")
	resumeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), exportResumeTimeout)
	resumeErr := b.resumeSnapshotSource(resumeCtx, &metadata)
	cancel()
	if snapshotErr != nil || resumeErr != nil {
		cleanupErr := b.deleteTemporaryExportSnapshot(snapshotID)
		return state.InstanceMetadata{}, nil, errors.Join(snapshotErr, resumeErr, cleanupErr)
	}

	return b.temporaryExportMetadata(metadata, snapshotID)
}

func (b *Backend) captureStoppedExportMetadata(
	ctx context.Context,
	metadata state.InstanceMetadata,
) (state.InstanceMetadata, func() error, error) {
	snapshotID := uuid.NewString()
	if _, err := b.snapshots.CreateStoppedWithID(ctx, snapshotID, metadata, "portable-export"); err != nil {
		return state.InstanceMetadata{}, nil, errors.Join(err, b.deleteTemporaryExportSnapshot(snapshotID))
	}
	return b.temporaryExportMetadata(metadata, snapshotID)
}

func (b *Backend) temporaryExportMetadata(
	metadata state.InstanceMetadata,
	snapshotID string,
) (state.InstanceMetadata, func() error, error) {
	exportMetadata := metadata
	exportMetadata.OverlayDisk = filepath.Join(b.paths.SnapshotPayloadDir(snapshotID), "overlay.raw")
	cleanup := func() error {
		return b.deleteTemporaryExportSnapshot(snapshotID)
	}
	return exportMetadata, cleanup, nil
}

func (b *Backend) deleteTemporaryExportSnapshot(snapshotID string) error {
	err := b.snapshots.Delete(snapshotID)
	if err == nil || errors.Is(err, snapshot.ErrNotFound) {
		return nil
	}
	return fmt.Errorf("delete temporary export snapshot %s: %w", snapshotID, err)
}

func (b *Backend) PullImage(ctx context.Context, imageName string, registryDTO *microvm.Registry, platform string) error {
	defer b.requestSupportDiskSample()
	_, err := b.images.Materialize(ctx, imageName, registryDTO, platform)
	return err
}

func (b *Backend) BuildImage(ctx context.Context, request microvm.BuildRequest) error {
	defer b.requestSupportDiskSample()
	_, err := b.builds.Build(ctx, request)
	return err
}

func (b *Backend) TagImage(ctx context.Context, imageName, tag string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	return b.images.Tag(imageName, tag)
}

func (b *Backend) PushImage(ctx context.Context, tag string, registryDTO *microvm.Registry) error {
	_, image, err := b.images.LoadImage(tag)
	if err != nil {
		return err
	}
	return b.images.Push(ctx, image, tag, registryDTO)
}

func (b *Backend) RemoveImage(ctx context.Context, imageName string) error {
	defer b.requestSupportDiskSample()
	if err := ctx.Err(); err != nil {
		return err
	}
	record, err := b.images.ReadReference(imageName)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if errors.Is(err, imagecache.ErrCorruptMetadata) {
		return b.quarantineCorruptImage(ctx, imageName, err)
	}
	if err != nil {
		return err
	}
	if b.pinned(imageName, record) {
		return nil
	}
	if err := b.images.Remove(imageName); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	protected, err := b.protectedImageDirs()
	if err != nil {
		return fmt.Errorf("find images held by runtimes: %w", err)
	}
	if err := b.images.Release(ctx, record, protected); err != nil {
		return fmt.Errorf("release image %s: %w", imageName, err)
	}
	return nil
}

func (b *Backend) releaseOrphanedImages(ctx context.Context) error {
	defer b.requestSupportDiskSample()
	protected, err := b.protectedImageDirs()
	if err != nil {
		return fmt.Errorf("find images held by runtimes: %w", err)
	}
	released, err := b.images.ReleaseOrphans(ctx, protected, func(record imagecache.ImageRecord) bool {
		return b.pinned(record.Reference, record)
	})
	if released > 0 {
		slog.InfoContext(ctx, "orphaned images released", "released", released)
	}
	return err
}

func (b *Backend) pinned(imageName string, record imagecache.ImageRecord) bool {
	for _, image := range b.pinnedImages {
		if image == imageName || strings.HasSuffix(image, imageDigestSeparator+record.Digest) {
			return true
		}
	}
	return false
}

func (b *Backend) ImageInfo(ctx context.Context, imageName string) (microvm.ImageInfo, error) {
	if err := ctx.Err(); err != nil {
		return microvm.ImageInfo{}, err
	}
	record, err := b.images.ReadReference(imageName)
	if errors.Is(err, imagecache.ErrCorruptMetadata) {
		if quarantineErr := b.quarantineCorruptImage(ctx, imageName, err); quarantineErr != nil {
			return microvm.ImageInfo{}, errors.Join(err, quarantineErr)
		}
		return microvm.ImageInfo{}, fmt.Errorf("%w: %w", os.ErrNotExist, err)
	}
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	return imageInfoFromRecord(record), nil
}

func (b *Backend) quarantineCorruptImage(ctx context.Context, imageName string, cause error) error {
	slog.ErrorContext(ctx, "Quarantining an image whose metadata is corrupt", "image", imageName, "error", cause)
	protected, err := b.protectedImageDirs()
	if err != nil {
		return fmt.Errorf("find images held by runtimes: %w", err)
	}
	if err := b.images.Quarantine(imageName, protected); err != nil {
		return fmt.Errorf("quarantine corrupt image %s: %w", imageName, err)
	}
	return nil
}

func (b *Backend) InspectImage(ctx context.Context, imageName string, registry *microvm.Registry, platform string) (microvm.ImageInfo, error) {
	record, err := b.images.Resolve(ctx, imageName, registry, platform)
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	return imageInfoFromRecord(record), nil
}

func imageInfoFromRecord(record imagecache.ImageRecord) microvm.ImageInfo {
	return microvm.ImageInfo{
		Reference:  record.Reference,
		Repository: record.Repository,
		Digest:     record.Digest,
		Platform:   record.Platform,
		Entrypoint: append([]string(nil), record.Entrypoint...),
		Command:    append([]string(nil), record.Cmd...),
		SizeBytes:  record.SizeBytes,
	}
}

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

package images

import (
	"context"
	"fmt"
	"time"

	"github.com/google/go-containerregistry/pkg/v1/remote"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/erofs"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
)

type downloadReport func(downloadedBytes, totalBytes int64)

func unreportedDownload(int64, int64) {}

type downloadCounter struct {
	downloaded int64
	total      int64
	report     downloadReport
}

func (counter *downloadCounter) Write(content []byte) (int, error) {
	counter.downloaded += int64(len(content))
	counter.report(counter.downloaded, counter.total)
	return len(content), nil
}

func (s *Store) ensureDiskArtifact(ctx context.Context, reference string, registry *microvm.Registry, platform string, report downloadReport) (Record, error) {
	ref, err := imageref.ParseReference(reference)
	if err != nil {
		return Record{}, err
	}
	if !ref.IsDigest() {
		return Record{}, fmt.Errorf("%w: disk artifact %q must be digest-pinned", imageref.ErrInvalidReference, reference)
	}
	wanted, err := imageref.ResolvePlatform(platform)
	if err != nil {
		return Record{}, err
	}
	if record, err := s.cachedDigest(ref.Repository(), ref.Digest(), wanted); err == nil {
		return record, nil
	}
	return s.prepareOnce(ctx, ref.Repository(), ref.Digest(), func(ctx context.Context) (Record, error) {
		if record, err := s.cachedDigest(ref.Repository(), ref.Digest(), wanted); err == nil {
			return record, nil
		}
		return s.installDiskArtifact(ctx, ref, registry, wanted, report)
	})
}

func (s *Store) installDiskArtifact(ctx context.Context, ref imageref.Reference, registry *microvm.Registry, platform imageref.Platform, report downloadReport) (Record, error) {
	startedAt := time.Now()
	registryRef, err := ociregistry.ParseRegistryReference(ref.String(), registry)
	if err != nil {
		return Record{}, fmt.Errorf("%w: parse disk artifact reference: %w", imageref.ErrInvalidReference, err)
	}
	artifact, err := remote.Image(registryRef, ociregistry.RemoteOptions(ctx, s.guard, registry, platform, ociregistry.RegistryAuthenticationAnonymous)...)
	if err != nil {
		return Record{}, ociregistry.ClassifyRegistryError(fmt.Errorf("fetch disk artifact %s: %w", ref, err))
	}
	disk, err := erofs.OpenDiskArtifact(artifact, ref.Digest())
	if err != nil {
		return Record{}, fmt.Errorf("disk artifact %s: %w", ref, err)
	}
	diskPath := s.paths.ImageDisk(ref.Repository(), ref.DigestHex())
	diskSize, err := installDisk(diskPath, func(temporaryPath string) (int64, error) {
		return disk.WriteDisk(temporaryPath, &downloadCounter{total: disk.CompressedBytes(), report: report})
	})
	if err != nil {
		return Record{}, fmt.Errorf("install disk artifact %s: %w", ref, err)
	}
	now := time.Now().UTC()
	record := Record{
		Reference: ref.String(), Repository: ref.Repository(), Digest: ref.Digest(),
		Platform: platform.String(), Status: StatusReady, Source: SourceDiskArtifact, SizeBytes: diskSize,
		CreatedAt: now, UpdatedAt: now,
	}
	if err := s.Write(record); err != nil {
		return Record{}, err
	}
	s.logger.InfoContext(
		ctx,
		"disk artifact installed",
		"reference", record.Reference,
		"compressed_bytes", disk.CompressedBytes(),
		"disk_bytes", diskSize,
		"total_ms", time.Since(startedAt).Milliseconds(),
	)
	return record, nil
}

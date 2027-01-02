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
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"time"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/snapflowio/microvm-go/erofs"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
)

func preparationKey(repository, digest string) string {
	return repository + imageref.DigestSeparator + digest
}

type imageOpener func(ctx context.Context) (v1.Image, error)

type preparationFlight struct {
	ctx     context.Context
	cancel  context.CancelFunc
	waiters int
}

func (s *Store) joinPreparation(ctx context.Context, key string) (*preparationFlight, func()) {
	s.preparingMu.Lock()
	defer s.preparingMu.Unlock()
	flight, found := s.flying[key]
	if !found {
		flight = &preparationFlight{}
		flight.ctx, flight.cancel = context.WithCancel(context.WithoutCancel(ctx))
		s.flying[key] = flight
	}
	flight.waiters++
	return flight, func() {
		s.preparingMu.Lock()
		defer s.preparingMu.Unlock()
		flight.waiters--
		if flight.waiters == 0 {
			flight.cancel()
			delete(s.flying, key)
			s.flights.Forget(key)
		}
	}
}

func (s *Store) prepareOnce(ctx context.Context, repository, digest string, prepare func(context.Context) (Record, error)) (Record, error) {
	key := preparationKey(repository, digest)
	flight, leave := s.joinPreparation(ctx, key)
	defer leave()
	results := s.flights.DoChan(key, func() (any, error) {
		select {
		case s.slots <- struct{}{}:
		case <-flight.ctx.Done():
			return nil, fmt.Errorf("wait for an image preparation slot: %w", flight.ctx.Err())
		}
		defer func() { <-s.slots }()
		defer s.beginPreparing(digestHex(digest))()
		return prepare(flight.ctx)
	})
	select {
	case <-ctx.Done():
		return Record{}, fmt.Errorf("wait to prepare image: %w", ctx.Err())
	case result := <-results:
		if result.Err != nil {
			return Record{}, result.Err
		}
		record, ok := result.Val.(Record)
		if !ok {
			return Record{}, errors.New("image preparation returned an unexpected result")
		}
		return record, nil
	}
}

func (s *Store) beginPreparing(digestHexValue string) func() {
	s.releases.RLock()
	defer s.releases.RUnlock()
	s.preparingMu.Lock()
	defer s.preparingMu.Unlock()
	s.preparing[digestHexValue]++
	return func() {
		s.preparingMu.Lock()
		defer s.preparingMu.Unlock()
		s.preparing[digestHexValue]--
		if s.preparing[digestHexValue] == 0 {
			delete(s.preparing, digestHexValue)
		}
	}
}

func (s *Store) isPreparing(digestHexValue string) bool {
	s.preparingMu.Lock()
	defer s.preparingMu.Unlock()
	return s.preparing[digestHexValue] > 0
}

func (s *Store) retained(digestDir, digestHexValue string, protected map[string]bool) bool {
	return protected[digestDir] || s.isPreparing(digestHexValue)
}

func (s *Store) materializeResolved(ctx context.Context, metadata ociregistry.Metadata, open imageOpener) (Record, error) {
	if record, err := s.linkCached(metadata); err == nil {
		return record, nil
	}
	defer s.beginPreparing(digestHex(metadata.Digest))()
	_, err := s.prepareOnce(ctx, metadata.Repository, metadata.Digest, func(ctx context.Context) (Record, error) {
		if cached, cacheErr := s.cachedDigest(metadata.Repository, metadata.Digest, metadata.Platform); cacheErr == nil {
			return cached, nil
		}
		image, err := open(ctx)
		if err != nil {
			return Record{}, err
		}
		return s.prepareImage(ctx, metadata, image)
	})
	if err != nil {
		return Record{}, err
	}
	return s.linkCached(metadata)
}

func (s *Store) linkCached(metadata ociregistry.Metadata) (Record, error) {
	s.releases.RLock()
	defer s.releases.RUnlock()
	record, err := s.cachedDigest(metadata.Repository, metadata.Digest, metadata.Platform)
	if err != nil {
		return Record{}, err
	}
	if err := s.linkReference(metadata.Reference, record); err != nil {
		return Record{}, err
	}
	return record, nil
}

func (s *Store) prepareImage(ctx context.Context, metadata ociregistry.Metadata, image v1.Image) (record Record, resultErr error) {
	startedAt := time.Now()
	layoutTag := digestHex(metadata.Digest)
	missingBytes, err := s.layout.MissingBytes(image, layoutTag)
	if err != nil {
		return Record{}, err
	}
	workspace, err := s.scratch.Open(ctx, layoutTag, missingBytes)
	if err != nil {
		return Record{}, err
	}
	defer func() { resultErr = errors.Join(resultErr, workspace.Close()) }()
	if err := s.layout.PullImage(ctx, image, layoutTag); err != nil {
		return Record{}, err
	}
	if err := workspace.Settle(); err != nil {
		s.logger.WarnContext(ctx, "could not resample machine disk usage after an image download", "digest", metadata.Digest, "error", err)
	}
	fetchDuration := time.Since(startedAt)
	cached, err := s.layout.Image(layoutTag)
	if err != nil {
		return Record{}, err
	}
	diskPath := s.paths.ImageDisk(metadata.Repository, layoutTag)
	conversion, err := installDisk(diskPath, func(temporaryPath string) (erofs.ConversionReport, error) {
		return s.formatter.Convert(ctx, erofs.ConvertRequest{
			Image: cached, DiskPath: temporaryPath, WorkDir: workspace.Path(), Identity: metadata.Digest,
		})
	})
	if err != nil {
		return Record{}, fmt.Errorf("convert image %s to EROFS: %w", metadata.Reference, err)
	}
	record = recordFromMetadata(metadata, StatusReady, conversion.DiskBytes)
	if err := s.Write(record); err != nil {
		return Record{}, err
	}
	s.logPreparation(ctx, metadata, fetchDuration, conversion, time.Since(startedAt))
	return record, nil
}

func installDisk[T any](diskPath string, write func(temporaryPath string) (T, error)) (result T, resultErr error) {
	if err := os.MkdirAll(filepath.Dir(diskPath), fileio.SharedDirectory); err != nil {
		return result, fmt.Errorf("create prepared image directory: %w", err)
	}
	temporaryPath, err := reserveTemporaryPath(filepath.Dir(diskPath), temporaryDiskPrefix+temporaryPathSuffix)
	if err != nil {
		return result, err
	}
	defer func() {
		resultErr = errors.Join(resultErr, fileio.Remove(temporaryPath, "temporary rootfs disk"))
	}()
	written, err := write(temporaryPath)
	if err != nil {
		return result, err
	}
	if err := fileio.SyncPaths(temporaryPath); err != nil {
		return result, fmt.Errorf("sync prepared rootfs disk: %w", err)
	}
	if err := os.Rename(temporaryPath, diskPath); err != nil {
		return result, fmt.Errorf("install prepared rootfs disk: %w", err)
	}
	if err := fileio.SyncPaths(diskPath); err != nil {
		return result, fmt.Errorf("commit prepared rootfs disk: %w", err)
	}
	return written, nil
}

func (s *Store) logPreparation(ctx context.Context, metadata ociregistry.Metadata, fetch time.Duration, conversion erofs.ConversionReport, total time.Duration) {
	var compressed, uncompressed int64
	for index, layer := range conversion.Layers {
		compressed += layer.CompressedBytes
		uncompressed += layer.UncompressedBytes
		s.logger.InfoContext(
			ctx,
			"image layer converted",
			"digest", metadata.Digest,
			"layer_index", index,
			"layer_digest", layer.Digest,
			"media_type", layer.MediaType,
			"compressed_bytes", layer.CompressedBytes,
			"uncompressed_bytes", layer.UncompressedBytes,
			"convert_ms", layer.Duration.Milliseconds(),
		)
	}
	s.logger.InfoContext(
		ctx,
		"image prepared",
		"reference", metadata.Reference,
		"digest", metadata.Digest,
		"layers", len(conversion.Layers),
		"compressed_bytes", compressed,
		"uncompressed_bytes", uncompressed,
		"disk_bytes", conversion.DiskBytes,
		"fetch_ms", fetch.Milliseconds(),
		"convert_ms", conversion.StreamDuration.Milliseconds(),
		"merge_ms", conversion.MergeDuration.Milliseconds(),
		"total_ms", total.Milliseconds(),
	)
}

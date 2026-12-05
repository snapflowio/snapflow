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

package imagecache

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/objectupload"
	"github.com/snapflowio/microvm-go/internal/transferpolicy"
	"github.com/snapflowio/microvm-go/types"
	"golang.org/x/sync/singleflight"
)

const imagePreparationConcurrency = 2

type ImageStoreConfig struct {
	Paths     datadir.Layout
	Formatter *ErofsFormatter
	Guard     *RegistryGuard
	Transfers transferpolicy.Policy
}

type ImageStore struct {
	paths     datadir.Layout
	formatter *ErofsFormatter
	guard     *RegistryGuard
	uploader  objectupload.Uploader
	layout    *OCILayoutCache
	slots     chan struct{}
	flights   singleflight.Group
	releases  sync.RWMutex

	preparingMu sync.Mutex
	preparing   map[string]int

	entitlementsMu    sync.Mutex
	entitlementKeyMu  sync.Mutex
	entitlementSecret []byte
}

func NewImageStore(cfg ImageStoreConfig) (*ImageStore, error) {
	if strings.TrimSpace(cfg.Paths.DataDir()) == "" {
		return nil, errors.New("image store data directory is required")
	}
	if cfg.Formatter == nil {
		return nil, errors.New("image store EROFS formatter is required")
	}
	if cfg.Guard == nil {
		return nil, errors.New("image store registry guard is required")
	}
	layoutCache, err := NewOCILayoutCache(cfg.Paths.SystemOCICache())
	if err != nil {
		return nil, err
	}
	store := &ImageStore{
		paths:     cfg.Paths,
		formatter: cfg.Formatter,
		guard:     cfg.Guard,
		uploader:  objectupload.New(cfg.Transfers),
		layout:    layoutCache,
		slots:     make(chan struct{}, imagePreparationConcurrency),
		preparing: make(map[string]int),
	}
	if err := store.reclaimStaleCache(); err != nil {
		return nil, fmt.Errorf("reclaim stale image cache: %w", err)
	}
	return store, nil
}

func (s *ImageStore) Ensure(ctx context.Context, imageRef string, registry *types.Registry, platform string, policy types.ImagePullPolicy) (ImageRecord, error) {
	if err := validatePullPolicy(policy); err != nil {
		return ImageRecord{}, err
	}
	record, cacheErr := s.cachedReady(imageRef, platform)
	if cacheErr == nil {
		if policy == types.ImagePullNever {
			return record, nil
		}
		authorized, err := s.authorizeCached(ctx, imageRef, registry, platform, record)
		if err != nil || authorized {
			return record, err
		}
	} else if policy == types.ImagePullNever {
		return ImageRecord{}, fmt.Errorf("image %s for %s is not present in the prepared image cache: %w", imageRef, resolvedPlatformString(platform), cacheErr)
	}
	return s.Materialize(ctx, imageRef, registry, platform)
}

func (s *ImageStore) Materialize(ctx context.Context, imageRef string, registry *types.Registry, platform string) (ImageRecord, error) {
	metadata, image, err := FetchImage(ctx, s.guard, imageRef, registry, platform)
	if err != nil {
		return ImageRecord{}, err
	}
	record, err := s.materializeResolved(ctx, metadata, image)
	if err != nil {
		return ImageRecord{}, err
	}
	return record, s.entitle(registry, record.Repository, record.Digest)
}

func (s *ImageStore) Resolve(ctx context.Context, imageRef string, registry *types.Registry, platform string) (ImageRecord, error) {
	metadata, err := InspectImage(ctx, s.guard, imageRef, registry, platform)
	if err != nil {
		return ImageRecord{}, err
	}
	record := recordFromMetadata(metadata, ImageStatusResolved, metadata.SizeBytes)
	s.releases.RLock()
	defer s.releases.RUnlock()
	if err := s.Write(record); err != nil {
		return ImageRecord{}, err
	}
	if err := s.linkReference(metadata.Reference, record); err != nil {
		return ImageRecord{}, err
	}
	return record, nil
}

func (s *ImageStore) ImportImage(ctx context.Context, imageRef string, image Image) (ImageRecord, error) {
	ref, err := ParseImageRef(imageRef)
	if err != nil {
		return ImageRecord{}, err
	}
	metadata, err := MetadataFromImage(ref.String(), ref.Repository(), image)
	if err != nil {
		return ImageRecord{}, err
	}
	return s.materializeResolved(ctx, metadata, image)
}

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
	"log/slog"
	"os"
	"strings"
	"sync"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/erofs"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/scratch"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/images/ocilayout"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"golang.org/x/sync/singleflight"
)

const imagePreparationConcurrency = 2

type Protector interface {
	ProtectedImageDirs() (map[string]bool, error)
}

type StoreConfig struct {
	Paths          datadir.Layout
	Formatter      *erofs.Formatter
	Guard          *ociregistry.RegistryGuard
	Scratch        *scratch.Store
	Transfers      transfer.Policy
	Pinned         []string
	Bundles        []guest.Bundle
	BundleRegistry *microvm.Registry
	Protected      Protector
	Cache          *CacheIndex
	Logger         *slog.Logger
}

type Store struct {
	paths          datadir.Layout
	logger         *slog.Logger
	formatter      *erofs.Formatter
	guard          *ociregistry.RegistryGuard
	scratch        *scratch.Store
	uploader       transfer.Uploader
	layout         *ocilayout.Cache
	slots          chan struct{}
	flights        singleflight.Group
	releases       sync.RWMutex
	pinned         []string
	bundles        []guest.Bundle
	bundleRegistry *microvm.Registry
	protected      Protector
	wants          cacheWants

	preparingMu sync.Mutex
	preparing   map[string]int
	flying      map[string]*preparationFlight

	entitlementsMu    sync.Mutex
	entitlementKeyMu  sync.Mutex
	entitlementSecret []byte
}

func NewStore(cfg StoreConfig) (*Store, error) {
	if strings.TrimSpace(cfg.Paths.DataDir()) == "" {
		return nil, errors.New("image store data directory is required")
	}
	if cfg.Formatter == nil {
		return nil, errors.New("image store EROFS formatter is required")
	}
	if cfg.Guard == nil {
		return nil, errors.New("image store registry guard is required")
	}
	if cfg.Scratch == nil {
		return nil, errors.New("image store scratch disk is required")
	}
	if cfg.Protected == nil {
		return nil, errors.New("image store protected directory source is required")
	}
	if cfg.Cache == nil {
		return nil, errors.New("image store cache index is required")
	}
	layoutCache, err := ocilayout.NewCache(cfg.Paths.SystemOCICache(), cfg.Logger)
	if err != nil {
		return nil, err
	}
	store := &Store{
		paths:          cfg.Paths,
		formatter:      cfg.Formatter,
		guard:          cfg.Guard,
		scratch:        cfg.Scratch,
		uploader:       transfer.NewUploader(cfg.Transfers),
		layout:         layoutCache,
		slots:          make(chan struct{}, imagePreparationConcurrency),
		preparing:      make(map[string]int),
		flying:         make(map[string]*preparationFlight),
		pinned:         append([]string(nil), cfg.Pinned...),
		bundles:        cloneBundles(cfg.Bundles),
		protected:      cfg.Protected,
		logger:         cfg.Logger,
		bundleRegistry: cloneRegistry(cfg.BundleRegistry),
	}
	if err := store.reclaimStaleCache(); err != nil {
		return nil, fmt.Errorf("reclaim stale image cache: %w", err)
	}
	cfg.Cache.attach(store)
	return store, nil
}

func (s *Store) Ensure(ctx context.Context, imageRef string, registry *microvm.Registry, platform string, policy microvm.PullPolicy) (Record, error) {
	if err := imageref.ValidatePullPolicy(policy); err != nil {
		return Record{}, err
	}
	record, cacheErr := s.cachedReady(imageRef, platform)
	if cacheErr == nil {
		if policy == microvm.PullNever {
			return record, nil
		}
		authorized, err := s.authorizeCached(ctx, imageRef, registry, platform, record)
		if err != nil || authorized {
			return record, err
		}
	} else if policy == microvm.PullNever {
		return Record{}, fmt.Errorf("image %s for %s is not present in the prepared image cache: %w", imageRef, imageref.ResolvedPlatformString(platform), cacheErr)
	}
	return s.Materialize(ctx, imageRef, registry, platform)
}

func (s *Store) Materialize(ctx context.Context, imageRef string, registry *microvm.Registry, platform string) (Record, error) {
	metadata, err := ociregistry.Inspect(ctx, s.guard, imageRef, registry, platform)
	if err != nil {
		return Record{}, err
	}
	record, err := s.materializeResolved(ctx, metadata, func(ctx context.Context) (v1.Image, error) {
		return ociregistry.FetchResolved(ctx, s.guard, metadata, registry)
	})
	if err != nil {
		return Record{}, err
	}
	return record, s.entitle(registry, record.Repository, record.Digest)
}

func (s *Store) resolve(ctx context.Context, imageRef string, registry *microvm.Registry, platform string) (Record, error) {
	metadata, err := ociregistry.Inspect(ctx, s.guard, imageRef, registry, platform)
	if err != nil {
		return Record{}, err
	}
	s.releases.RLock()
	defer s.releases.RUnlock()
	record, err := s.Read(metadata.Repository, metadata.Digest)
	if errors.Is(err, os.ErrNotExist) || errors.Is(err, errCorruptMetadata) {
		record = recordFromMetadata(metadata, StatusResolved, metadata.SizeBytes)
		err = s.Write(record)
	}
	if err != nil {
		return Record{}, err
	}
	if err := s.linkReference(metadata.Reference, record); err != nil {
		return Record{}, err
	}
	return record, nil
}

func (s *Store) ImportImage(ctx context.Context, imageRef string, image v1.Image) (Record, error) {
	ref, err := imageref.ParseReference(imageRef)
	if err != nil {
		return Record{}, err
	}
	metadata, err := ociregistry.MetadataFromImage(ref.String(), ref.Repository(), image)
	if err != nil {
		return Record{}, err
	}
	return s.materializeResolved(ctx, metadata, func(context.Context) (v1.Image, error) { return image, nil })
}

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

package templates

import (
	"context"
	"log/slog"
	"sync"
	"sync/atomic"
	"time"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/vm"
	"golang.org/x/sync/singleflight"
)

const (
	defaultCacheEntries       = 32
	defaultCacheBytes         = 64 * units.GiB
	defaultBuildConcurrency   = 2
	defaultMaxUnusedAge       = 24 * time.Hour
	buildTimeout              = 5 * time.Minute
	usageTouchInterval        = 5 * time.Minute
	touchesPerUnusedAge       = 4
	collectionsPerUnusedAge   = 4
	maximumCollectionInterval = 10 * time.Minute
)

type SeedBooter interface {
	BootSeed(ctx context.Context, request microvm.CreateRequest) error
}

type MemberPreparer interface {
	PrepareMember(ctx context.Context, memberID, keyID string, key Key, seedID string) (Member, error)
}

type Destroyer interface {
	Destroy(ctx context.Context, id string) error
}

type Config struct {
	Paths           datadir.Layout
	CacheEntries    int
	CacheBytes      int64
	MaxUnusedAge    time.Duration
	BuildLimit      int
	PoolSize        int
	CloneAvailable  bool
	SnapshotSupport error
	NetworkConfig   network.Config
	Networked       bool
	Images          *images.Store
	Launcher        *vm.Launcher
	Admission       *admission.Controller
	Background      *sync.WaitGroup
	Seeds           SeedBooter
	Members         MemberPreparer
	Instances       Destroyer
	Logger          *slog.Logger
}

type Cache struct {
	paths            datadir.Layout
	logger           *slog.Logger
	seeds            SeedBooter
	instances        Destroyer
	images           *images.Store
	launcher         *vm.Launcher
	admission        *admission.Controller
	pool             *Pool
	snapshotSupport  error
	networkConfig    network.Config
	networked        bool
	cacheEntries     int
	cacheBytes       int64
	maxUnusedAge     time.Duration
	builds           singleflight.Group
	buildSlots       chan struct{}
	mu               sync.RWMutex
	building         map[string]struct{}
	reclaiming       map[string]struct{}
	queue            map[string]queuedSeed
	misses           map[string]time.Time
	queued           chan struct{}
	collections      chan struct{}
	retention        retention
	digests          sync.Map
	cloneAvailable   bool
	cloneUnavailable atomic.Bool
	fingerprint      machineFingerprint
	fingerprintErr   error
}

func NewCache(cfg Config) *Cache {
	fingerprint, fingerprintErr := readMachineFingerprint()
	cache := &Cache{
		paths:           cfg.Paths,
		logger:          cfg.Logger,
		seeds:           cfg.Seeds,
		instances:       cfg.Instances,
		images:          cfg.Images,
		launcher:        cfg.Launcher,
		admission:       cfg.Admission,
		snapshotSupport: cfg.SnapshotSupport,
		networkConfig:   cfg.NetworkConfig,
		networked:       cfg.Networked,
		cacheEntries:    positiveOr(cfg.CacheEntries, defaultCacheEntries),
		cacheBytes:      positiveOr(cfg.CacheBytes, defaultCacheBytes),
		maxUnusedAge:    positiveOr(cfg.MaxUnusedAge, defaultMaxUnusedAge),
		buildSlots:      make(chan struct{}, positiveOr(cfg.BuildLimit, defaultBuildConcurrency)),
		building:        make(map[string]struct{}),
		reclaiming:      make(map[string]struct{}),
		queue:           make(map[string]queuedSeed),
		misses:          make(map[string]time.Time),
		queued:          make(chan struct{}, 1),
		collections:     make(chan struct{}, 1),
		retention:       retention{retained: make(map[string]struct{}), released: make(map[string]struct{})},
		cloneAvailable:  cfg.CloneAvailable,
		fingerprint:     fingerprint,
		fingerprintErr:  fingerprintErr,
	}
	cache.pool = newPool(cfg.PoolSize, cache, cfg.Members, cfg.Background)
	return cache
}

func positiveOr[T int | int64 | time.Duration](value, defaultValue T) T {
	if value > 0 {
		return value
	}
	return defaultValue
}

func (c *Cache) Pool() *Pool {
	return c.pool
}

func (c *Cache) cloneable() bool {
	return c.cloneAvailable && !c.cloneUnavailable.Load()
}

func (c *Cache) MarkCloneUnavailable() {
	c.cloneUnavailable.Store(true)
}

func (c *Cache) Pin(keyID string, key Key) (func(), error) {
	c.mu.RLock()
	manifest, err := c.loadManifest(keyID)
	if err == nil {
		err = c.validateSeed(manifest, key, verifyArtifactIdentity)
	}
	if err != nil {
		c.mu.RUnlock()
		return nil, err
	}
	return c.mu.RUnlock, nil
}

func (c *Cache) Invalidate(keyID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.invalidateLocked(keyID)
}

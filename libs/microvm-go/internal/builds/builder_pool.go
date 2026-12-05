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
package builds

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/moby/buildkit/client"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/ext4"
	"github.com/snapflowio/microvm-go/internal/images"
)

var errBuilderReconfiguring = errors.New("the organization builder is busy with a different daemon configuration")

type builderStartError struct {
	err  error
	logs BuilderLogs
}

func (failure *builderStartError) Error() string { return failure.err.Error() }

func (failure *builderStartError) Unwrap() error { return failure.err }

func builderLogsOf(err error) BuilderLogs {
	var failure *builderStartError
	if errors.As(err, &failure) {
		return failure.logs
	}
	return BuilderLogs{}
}

type warmBuilder struct {
	key       string
	tenant    string
	id        string
	config    []byte
	client    *client.Client
	ready     chan struct{}
	startErr  error
	started   bool
	active    int
	lastUsed  time.Time
	phases    BuilderPhases
	readyTime time.Duration
}

type builderLease struct {
	pool    *builderPool
	builder *warmBuilder
	cold    bool
}

type builderPool struct {
	machine  BuilderMachine
	paths    datadir.Layout
	config   Config
	capacity int
	now      func() time.Time
	ready    func(context.Context, *client.Client) error
	mu       sync.Mutex
	builders map[string]*warmBuilder
	stopping map[string]chan struct{}
}

func newBuilderPool(machine BuilderMachine, paths datadir.Layout, config Config) *builderPool {
	return &builderPool{
		machine:  machine,
		paths:    paths,
		config:   config,
		capacity: config.MaxConcurrent,
		now:      time.Now,
		ready:    waitForDaemon,
		builders: make(map[string]*warmBuilder),
		stopping: make(map[string]chan struct{}),
	}
}

func tenantKey(tenant string) string {
	digest := sha256.Sum256([]byte(tenant))
	return hex.EncodeToString(digest[:builderTenantKeyBytes])
}

func (pool *builderPool) acquire(ctx context.Context, tenant string, daemonConfig []byte) (builderLease, error) {
	key := tenantKey(tenant)
	pool.mu.Lock()
	if stopped, stopping := pool.stopping[key]; stopping {
		pool.mu.Unlock()
		select {
		case <-stopped:
		case <-ctx.Done():
			return builderLease{}, fmt.Errorf("wait for the previous organization builder to stop: %w", ctx.Err())
		}
		return pool.acquire(ctx, tenant, daemonConfig)
	}
	if existing, found := pool.builders[key]; found {
		if !bytes.Equal(existing.config, daemonConfig) {
			if existing.active > 0 || !existing.started {
				pool.mu.Unlock()
				return builderLease{}, errBuilderReconfiguring
			}
			pool.retireLocked(existing)
			pool.mu.Unlock()
			pool.stopRetired(ctx, existing)
			return pool.acquire(ctx, tenant, daemonConfig)
		}
		existing.active++
		wasIdle := existing.active == 1
		pool.mu.Unlock()
		if wasIdle {
			pool.machine.ClearBuilderIdle(existing.id)
		}
		return pool.awaitReady(ctx, existing)
	}
	evicted := pool.evictLeastRecentlyUsedLocked()
	builder := &warmBuilder{key: key, tenant: tenant, id: uuid.NewString(), config: daemonConfig, ready: make(chan struct{}), active: 1}
	pool.builders[key] = builder
	pool.mu.Unlock()
	if evicted != nil {
		pool.stopRetired(ctx, evicted)
	}
	go pool.startShared(context.WithoutCancel(ctx), builder)
	lease, err := pool.awaitReady(ctx, builder)
	lease.cold = err == nil
	return lease, err
}

func (pool *builderPool) startShared(ctx context.Context, builder *warmBuilder) {
	err := pool.start(ctx, builder)
	var startErr error
	if err != nil {
		startErr = &builderStartError{err: err, logs: pool.machine.BuilderLogs(builder.id)}
	}
	pool.mu.Lock()
	builder.startErr = startErr
	builder.started = true
	pooled := pool.builders[builder.key] == builder
	discard := startErr != nil || (!pooled && builder.active == 0)
	if discard && pooled {
		pool.retireLocked(builder)
	}
	idle := !discard && pooled && builder.active == 0
	if idle {
		builder.lastUsed = pool.now()
	}
	pool.mu.Unlock()
	close(builder.ready)
	if discard {
		pool.stopRetired(ctx, builder)
		return
	}
	if idle {
		pool.markIdle(ctx, builder)
	}
}

func (pool *builderPool) awaitReady(ctx context.Context, builder *warmBuilder) (builderLease, error) {
	select {
	case <-builder.ready:
	case <-ctx.Done():
		pool.release(ctx, builder, true)
		return builderLease{}, fmt.Errorf("wait for organization builder: %w", ctx.Err())
	}
	if builder.startErr != nil {
		return builderLease{}, builder.startErr
	}
	return builderLease{pool: pool, builder: builder}, nil
}

func (pool *builderPool) evictLeastRecentlyUsedLocked() *warmBuilder {
	if len(pool.builders) < pool.capacity {
		return nil
	}
	var oldest *warmBuilder
	for _, candidate := range pool.builders {
		if candidate.active > 0 || !candidate.started {
			continue
		}
		if oldest == nil || candidate.lastUsed.Before(oldest.lastUsed) {
			oldest = candidate
		}
	}
	if oldest != nil {
		pool.retireLocked(oldest)
	}
	return oldest
}

func (pool *builderPool) start(ctx context.Context, builder *warmBuilder) error {
	stateDisk, err := pool.ensureStateDisk(ctx, builder.key)
	if err != nil {
		return err
	}
	startedAt := time.Now()
	builder.phases, err = pool.machine.StartBuilder(ctx, BuilderSpec{
		ID:           builder.id,
		Tenant:       builder.tenant,
		BuilderImage: pool.config.BuilderImage,
		Platform:     images.MachinePlatform().String(),
		StateDisk:    stateDisk,
		StateMount:   builderStateMount,
		Command:      builderDaemonCommand(),
		ConfigFile:   BuilderFile{Path: builderDaemonConfig, Content: builder.config},
		CPUVCPUs:     pool.config.CPUVCPUs,
		MemoryGiB:    pool.config.MemoryGiB,
		WorkspaceGiB: pool.config.WorkspaceGiB,
	})
	if err != nil {
		return fmt.Errorf("start organization builder: %w", err)
	}
	builder.client, err = client.New(ctx, builderDaemonAddress(), client.WithContextDialer(func(dialCtx context.Context, address string) (net.Conn, error) {
		return pool.machine.DialBuilder(dialCtx, builder.id, builderDaemonPort)
	}))
	if err != nil {
		return fmt.Errorf("connect to organization builder: %w", err)
	}
	if err := pool.ready(ctx, builder.client); err != nil {
		return err
	}
	builder.readyTime = time.Since(startedAt)
	return nil
}

func waitForDaemon(ctx context.Context, daemon *client.Client) error {
	readyCtx, cancel := context.WithTimeout(ctx, builderDaemonReadyTimeout)
	defer cancel()
	ticker := time.NewTicker(builderDaemonPollInterval)
	defer ticker.Stop()
	for {
		lastErr := probeDaemon(readyCtx, daemon)
		if lastErr == nil {
			return nil
		}
		select {
		case <-readyCtx.Done():
			return fmt.Errorf("BuildKit in the organization builder did not answer on guest port %d within %s: %w",
				builderDaemonPort, builderDaemonReadyTimeout, errors.Join(readyCtx.Err(), lastErr))
		case <-ticker.C:
		}
	}
}

func probeDaemon(ctx context.Context, daemon *client.Client) error {
	probeCtx, cancel := context.WithTimeout(ctx, builderDaemonProbeTimeout)
	defer cancel()
	_, err := daemon.ListWorkers(probeCtx)
	return err
}

func (pool *builderPool) ensureStateDisk(ctx context.Context, key string) (string, error) {
	path := pool.paths.SystemBuilderState(key)
	if err := os.MkdirAll(filepath.Dir(path), builderStateDirPermission); err != nil {
		return "", fmt.Errorf("create organization builder state directory: %w", err)
	}
	now := pool.now()
	err := os.Chtimes(path, now, now)
	if err == nil {
		if journalErr := pool.machine.EnsureFilesystemJournal(ctx, path); journalErr != nil {
			slog.WarnContext(ctx, "could not add a journal to the organization builder state disk", "builder", key, "error", journalErr)
		}
		return path, nil
	}
	if !errors.Is(err, os.ErrNotExist) {
		return "", fmt.Errorf("record organization builder state use: %w", err)
	}
	if err := ext4.Create(ctx, path, pool.config.WorkspaceGiB*bytesPerGiB, nil); err != nil {
		return "", fmt.Errorf("create organization builder state disk: %w", err)
	}
	return path, nil
}

func (pool *builderPool) release(ctx context.Context, builder *warmBuilder, healthy bool) {
	pool.mu.Lock()
	builder.active--
	builder.lastUsed = pool.now()
	pooled := pool.builders[builder.key] == builder
	discard := !healthy && pooled
	if discard {
		pool.retireLocked(builder)
	}
	idle := pooled && !discard && builder.active == 0 && builder.started && builder.startErr == nil
	pool.mu.Unlock()
	if discard {
		pool.stopRetired(ctx, builder)
	}
	if idle {
		pool.markIdle(ctx, builder)
	}
}

func (pool *builderPool) markIdle(ctx context.Context, builder *warmBuilder) {
	reclaimContext := context.WithoutCancel(ctx)
	pool.machine.MarkBuilderIdle(builder.id, func() { go pool.reclaim(reclaimContext, builder) })
}

func (pool *builderPool) reclaim(ctx context.Context, builder *warmBuilder) {
	pool.mu.Lock()
	idle := pool.builders[builder.key] == builder && builder.active == 0
	if idle {
		pool.retireLocked(builder)
	}
	pool.mu.Unlock()
	if !idle {
		pool.machine.ClearBuilderIdle(builder.id)
		return
	}
	slog.InfoContext(ctx, "stopping an idle organization builder to free capacity for a waiting workload", "builder_id", builder.id)
	pool.stopRetired(ctx, builder)
}

func (pool *builderPool) retireLocked(builder *warmBuilder) {
	delete(pool.builders, builder.key)
	pool.stopping[builder.key] = make(chan struct{})
}

func (pool *builderPool) stopRetired(ctx context.Context, builder *warmBuilder) {
	pool.stop(ctx, builder)
	pool.mu.Lock()
	stopped, stopping := pool.stopping[builder.key]
	delete(pool.stopping, builder.key)
	pool.mu.Unlock()
	if stopping {
		close(stopped)
	}
}

func (pool *builderPool) stop(ctx context.Context, builder *warmBuilder) {
	stopContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), builderStopTimeout)
	defer cancel()
	var stopErrors []error
	if builder.client != nil {
		stopErrors = append(stopErrors, builder.client.Close())
	}
	stopErrors = append(stopErrors, pool.machine.StopBuilder(stopContext, builder.id))
	pool.machine.ClearBuilderIdle(builder.id)
	if err := errors.Join(stopErrors...); err != nil {
		slog.Warn("could not stop organization builder", "builder_id", builder.id, "error", err)
	}
}

func (lease builderLease) client() *client.Client {
	return lease.builder.client
}

func (lease builderLease) finish(ctx context.Context, buildErr error) {
	healthy := buildErr == nil || probeDaemon(context.WithoutCancel(ctx), lease.builder.client) == nil
	lease.pool.release(ctx, lease.builder, healthy)
}

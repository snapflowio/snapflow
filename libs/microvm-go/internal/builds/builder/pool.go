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

package builder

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

	"github.com/docker/go-units"

	"github.com/google/uuid"
	"github.com/moby/buildkit/client"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
)

var (
	errBuilderReconfiguring = errors.New("the organization builder is busy with a different daemon configuration")
	errDaemonUnavailable    = errors.New("BuildKit in the organization builder is not available")
)

type StartError struct {
	err  error
	Logs Logs
}

func (failure *StartError) Error() string { return failure.err.Error() }

func (failure *StartError) Unwrap() error { return failure.err }

type warmBuilder struct {
	key       string
	tenant    string
	size      Size
	ID        string
	config    []byte
	client    *client.Client
	ready     chan struct{}
	stopped   chan struct{}
	startErr  error
	started   bool
	active    int
	reserved  int
	lastUsed  time.Time
	Phases    Phases
	ReadyTime time.Duration
}

type Request struct {
	Tenant       string
	Size         Size
	DaemonConfig []byte
	Reserved     bool
}

type Lease struct {
	pool     *Pool
	Builder  *warmBuilder
	Cold     bool
	reserved bool
}

type Config struct {
	BuilderImage string
	Paths        datadir.Layout
	Admission    *admission.Controller
	Filesystems  blockstore.Filesystems
	VMs          VM
	Logger       *slog.Logger
}

type Pool struct {
	config   Config
	now      func() time.Time
	mu       sync.Mutex
	builders map[string]*warmBuilder
	stopping map[string]*warmBuilder
}

func NewPool(config Config) *Pool {
	return &Pool{
		config:   config,
		now:      time.Now,
		builders: make(map[string]*warmBuilder),
		stopping: make(map[string]*warmBuilder),
	}
}

func (request Request) key() string {
	digest := sha256.Sum256([]byte(request.Tenant))
	return hex.EncodeToString(digest[:builderTenantKeyBytes]) + request.Size.KeySuffix
}

func (pool *Pool) Acquire(ctx context.Context, request Request) (Lease, error) {
	key := request.key()
	pool.mu.Lock()
	if previous, stopping := pool.stopping[key]; stopping {
		pool.mu.Unlock()
		select {
		case <-previous.stopped:
		case <-ctx.Done():
			return Lease{}, fmt.Errorf("wait for the previous organization builder to stop: %w", ctx.Err())
		}
		return pool.Acquire(ctx, request)
	}
	if existing, found := pool.builders[key]; found {
		if !bytes.Equal(existing.config, request.DaemonConfig) {
			if existing.active > 0 || !existing.started {
				pool.mu.Unlock()
				return Lease{}, errBuilderReconfiguring
			}
			pool.retireLocked(existing)
			pool.mu.Unlock()
			pool.stopRetired(ctx, existing)
			return pool.Acquire(ctx, request)
		}
		lease := pool.leaseLocked(existing, request.Reserved)
		wasIdle := existing.active == 1
		pool.mu.Unlock()
		if wasIdle {
			pool.config.Admission.EndPreemptible(existing.ID)
		}
		return lease.awaitReady(ctx)
	}
	evicted := pool.evictLeastRecentlyUsedLocked(request.Size)
	builder := &warmBuilder{key: key, tenant: request.Tenant, size: request.Size, ID: uuid.NewString(), config: request.DaemonConfig, ready: make(chan struct{})}
	lease := pool.leaseLocked(builder, request.Reserved)
	lease.Cold = true
	pool.builders[key] = builder
	pool.mu.Unlock()
	if evicted != nil {
		pool.stopRetired(ctx, evicted)
	}
	go pool.startShared(context.WithoutCancel(ctx), builder)
	return lease.awaitReady(ctx)
}

func (pool *Pool) leaseLocked(builder *warmBuilder, reserved bool) Lease {
	builder.active++
	if reserved {
		builder.reserved++
	}
	return Lease{pool: pool, Builder: builder, reserved: reserved}
}

func (pool *Pool) startShared(ctx context.Context, builder *warmBuilder) {
	err := pool.start(ctx, builder)
	var startErr error
	if err != nil {
		startErr = &StartError{err: err, Logs: readLogs(pool.config.Paths, builder.ID)}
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

func (lease Lease) awaitReady(ctx context.Context) (Lease, error) {
	select {
	case <-lease.Builder.ready:
	case <-ctx.Done():
		lease.release(ctx, true)
		return Lease{}, fmt.Errorf("wait for organization builder: %w", ctx.Err())
	}
	if lease.Builder.startErr != nil {
		return Lease{}, lease.Builder.startErr
	}
	return lease, nil
}

func (pool *Pool) evictLeastRecentlyUsedLocked(size Size) *warmBuilder {
	var oldest *warmBuilder
	pooled := 0
	for _, candidate := range pool.builders {
		if candidate.size != size {
			continue
		}
		pooled++
		if candidate.active > 0 || !candidate.started {
			continue
		}
		if oldest == nil || candidate.lastUsed.Before(oldest.lastUsed) {
			oldest = candidate
		}
	}
	if pooled < size.WarmLimit || oldest == nil {
		return nil
	}
	pool.retireLocked(oldest)
	return oldest
}

func (pool *Pool) start(ctx context.Context, builder *warmBuilder) error {
	stateDisk, reused, err := pool.ensureStateDisk(ctx, builder)
	if err != nil {
		return err
	}
	err = pool.boot(ctx, builder, stateDisk)
	if err == nil || !reused || !errors.Is(err, errDaemonUnavailable) {
		return err
	}
	pool.config.Logger.WarnContext(ctx, "BuildKit did not start on the saved build cache; starting with an empty cache",
		"builder_id", builder.ID, "error", err, "console", readLogs(pool.config.Paths, builder.ID).Application)
	if err := pool.halt(ctx, builder); err != nil {
		return fmt.Errorf("stop the organization builder with an unusable build cache: %w", err)
	}
	builder.client = nil
	if err := pool.removeState(builderState{key: builder.key}); err != nil {
		return err
	}
	if stateDisk, _, err = pool.ensureStateDisk(ctx, builder); err != nil {
		return err
	}
	return pool.boot(ctx, builder, stateDisk)
}

func (pool *Pool) boot(ctx context.Context, builder *warmBuilder, stateDisk string) error {
	identity, err := newBuilderIdentity()
	if err != nil {
		return err
	}
	startedAt := time.Now()
	builder.Phases, err = pool.config.VMs.Start(ctx, Spec{
		ID:           builder.ID,
		Tenant:       builder.tenant,
		BuilderImage: pool.config.BuilderImage,
		Platform:     imageref.MachinePlatform().String(),
		StateDisk:    stateDisk,
		StateMount:   builderStateMount,
		Command:      builderDaemonCommand(),
		Env:          map[string]string{builderIdentityVariable: string(identity.bundle)},
		ConfigFile:   File{Path: builderDaemonConfig, Content: builder.config},
		CPUVCPUs:     builder.size.CPUVCPUs,
		MemoryGiB:    builder.size.MemoryGiB,
		WorkspaceGiB: builder.size.WorkspaceGiB,
	})
	if err != nil {
		return fmt.Errorf("start organization builder: %w", err)
	}
	connect := func(dialCtx context.Context, _ string) (net.Conn, error) {
		connection, dialErr := pool.config.VMs.Dial(dialCtx, builder.ID, builderDaemonPort)
		if dialErr != nil {
			return nil, dialErr
		}
		return identity.secure(dialCtx, connection)
	}
	if err := waitForDaemon(ctx, func(probeCtx context.Context) error {
		connection, dialErr := connect(probeCtx, "")
		if dialErr != nil {
			return dialErr
		}
		return connection.Close()
	}); err != nil {
		return err
	}
	builder.client, err = client.New(ctx, builderDaemonAddress(), client.WithContextDialer(connect))
	if err != nil {
		return fmt.Errorf("connect to organization builder: %w", err)
	}
	if err := waitForDaemon(ctx, func(probeCtx context.Context) error { return probeDaemon(probeCtx, builder.client) }); err != nil {
		return err
	}
	builder.ReadyTime = time.Since(startedAt)
	return nil
}

func waitForDaemon(ctx context.Context, probe func(context.Context) error) error {
	readyCtx, cancel := context.WithTimeout(ctx, builderDaemonReadyTimeout)
	defer cancel()
	ticker := time.NewTicker(builderDaemonPollInterval)
	defer ticker.Stop()
	for {
		lastErr := probe(readyCtx)
		if lastErr == nil {
			return nil
		}
		if errors.Is(lastErr, ErrBuilderExited) {
			return errors.Join(errDaemonUnavailable, lastErr)
		}
		select {
		case <-readyCtx.Done():
			return fmt.Errorf("%w: no answer on guest port %d within %s: %w",
				errDaemonUnavailable, builderDaemonPort, builderDaemonReadyTimeout, errors.Join(readyCtx.Err(), lastErr))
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

func (pool *Pool) ensureStateDisk(ctx context.Context, builder *warmBuilder) (path string, reused bool, err error) {
	path = pool.config.Paths.SystemBuilderState(builder.key)
	if err := os.MkdirAll(filepath.Dir(path), builderStateDirPermission); err != nil {
		return "", false, fmt.Errorf("create organization builder state directory: %w", err)
	}
	now := pool.now()
	err = os.Chtimes(path, now, now)
	if err == nil {
		if journalErr := pool.config.Filesystems.EnsureJournal(ctx, path); journalErr != nil {
			pool.config.Logger.WarnContext(ctx, "could not add a journal to the organization builder state disk", "builder", builder.key, "error", journalErr)
		}
		return path, true, nil
	}
	if !errors.Is(err, os.ErrNotExist) {
		return "", false, fmt.Errorf("record organization builder state use: %w", err)
	}
	if err := ext4.Create(ctx, path, builder.size.WorkspaceGiB*units.GiB, nil); err != nil {
		return "", false, fmt.Errorf("create organization builder state disk: %w", err)
	}
	return path, false, nil
}

func (pool *Pool) Unreported() []string {
	pool.mu.Lock()
	defer pool.mu.Unlock()
	var ids []string
	for _, builder := range pool.builders {
		if builder.reserved > 0 || (builder.started && builder.active == 0) {
			ids = append(ids, builder.ID)
		}
	}
	for _, builder := range pool.stopping {
		ids = append(ids, builder.ID)
	}
	return ids
}

func (lease Lease) release(ctx context.Context, healthy bool) {
	pool, builder := lease.pool, lease.Builder
	pool.mu.Lock()
	builder.active--
	if lease.reserved {
		builder.reserved--
	}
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

func (pool *Pool) markIdle(ctx context.Context, builder *warmBuilder) {
	reclaimContext := context.WithoutCancel(ctx)
	pool.config.Admission.BeginPreemptible(builder.ID, func() { go pool.reclaim(reclaimContext, builder) })
}

func (pool *Pool) reclaim(ctx context.Context, builder *warmBuilder) {
	pool.mu.Lock()
	idle := pool.builders[builder.key] == builder && builder.active == 0
	if idle {
		pool.retireLocked(builder)
	}
	pool.mu.Unlock()
	if !idle {
		pool.config.Admission.EndPreemptible(builder.ID)
		return
	}
	pool.config.Logger.InfoContext(ctx, "stopping an idle organization builder to free capacity for a waiting workload", "builder_id", builder.ID)
	pool.stopRetired(ctx, builder)
}

func (pool *Pool) retireLocked(builder *warmBuilder) {
	delete(pool.builders, builder.key)
	builder.stopped = make(chan struct{})
	pool.stopping[builder.key] = builder
}

func (pool *Pool) stopRetired(ctx context.Context, builder *warmBuilder) {
	pool.stop(ctx, builder)
	pool.mu.Lock()
	retired, stopping := pool.stopping[builder.key]
	delete(pool.stopping, builder.key)
	pool.mu.Unlock()
	if stopping {
		close(retired.stopped)
	}
}

func (pool *Pool) stop(ctx context.Context, builder *warmBuilder) {
	err := pool.halt(ctx, builder)
	pool.config.Admission.EndPreemptible(builder.ID)
	if err != nil {
		pool.config.Logger.WarnContext(ctx, "could not stop organization builder", "builder_id", builder.ID, "error", err)
	}
}

func (pool *Pool) halt(ctx context.Context, builder *warmBuilder) error {
	stopContext, cancel := context.WithTimeout(context.WithoutCancel(ctx), builderStopTimeout)
	defer cancel()
	var closeErr error
	if builder.client != nil {
		closeErr = builder.client.Close()
	}
	return errors.Join(closeErr, pool.config.VMs.Stop(stopContext, builder.ID))
}

func (lease Lease) Client() *client.Client {
	return lease.Builder.client
}

func (lease Lease) Finish(ctx context.Context, buildErr error) {
	healthy := buildErr == nil || probeDaemon(context.WithoutCancel(ctx), lease.Builder.client) == nil
	lease.release(ctx, healthy)
}

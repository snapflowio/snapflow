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
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/transfer"
)

const (
	contextDirectory = "context"
	ociDirectory     = "oci"

	builderWaitNotice = "[snapflow] waiting for builder capacity: %v\n"

	buildDiskAllocationPrefix = "__build__:"
)

type Manager struct {
	config    Config
	builders  *builderPool
	slots     chan struct{}
	diskMu    sync.Mutex
	diskHolds map[string]int
	uploads   *http.Client
}

func NewManager(config Config) (*Manager, error) {
	if config.VMs == nil {
		return nil, errors.New("isolated builder VMs are required")
	}
	config = config.Normalize()
	return &Manager{
		config:    config,
		builders:  newBuilderPool(config),
		slots:     make(chan struct{}, config.MaxConcurrent),
		diskHolds: make(map[string]int),
		uploads:   transfer.NewClient(),
	}, nil
}

func (m *Manager) Run(ctx context.Context) {
	m.builders.run(ctx)
}

type buildWorkspace struct {
	dir     string
	context string
	oci     string
}

func newBuildWorkspace(dir string) buildWorkspace {
	return buildWorkspace{
		dir:     dir,
		context: filepath.Join(dir, contextDirectory),
		oci:     filepath.Join(dir, ociDirectory),
	}
}

func (w buildWorkspace) remove() error {
	if err := os.RemoveAll(w.dir); err != nil {
		return fmt.Errorf("remove build workspace %s: %w", w.dir, err)
	}
	return nil
}

func (m *Manager) Build(ctx context.Context, request microvm.BuildRequest) (record images.Record, resultErr error) {
	if strings.TrimSpace(request.Image) == "" {
		return images.Record{}, errors.New("build image reference is required")
	}
	if strings.TrimSpace(request.Tenant) == "" {
		return images.Record{}, errors.New("build tenant is required")
	}
	if err := m.acquire(ctx); err != nil {
		return images.Record{}, err
	}
	defer m.release()

	startedAt := time.Now()
	phases := buildPhases{}
	workspace := newBuildWorkspace(m.config.Paths.SystemBuild(newBuilderInstanceID()))
	defer func() {
		resultErr = errors.Join(resultErr, workspace.remove())
	}()
	cache, err := resolveCacheRegistry(request.CacheRegistry, m.config.MachineGateway)
	if err != nil {
		return images.Record{}, err
	}
	if err := PrepareContext(ctx, workspace.context, request, m.config); err != nil {
		return images.Record{}, err
	}
	credentials, err := newRegistryCredentials(request.SourceRegistries, cache)
	if err != nil {
		return images.Record{}, err
	}
	daemonConfig, err := cache.daemonConfig()
	if err != nil {
		return images.Record{}, err
	}
	phases.context = time.Since(startedAt)
	job := buildJob{workspace: workspace, request: request, cache: cache, credentials: credentials, daemonConfig: daemonConfig}
	if err := m.runBuild(ctx, job, &phases); err != nil {
		return images.Record{}, err
	}
	record, err = m.importOutput(ctx, workspace, request, &phases)
	if err != nil {
		return images.Record{}, err
	}
	phases.total = time.Since(startedAt)
	phases.log(ctx, m.config.Logger, request.Image)
	return record, nil
}

type buildJob struct {
	workspace    buildWorkspace
	request      microvm.BuildRequest
	cache        cacheRegistry
	credentials  registryCredentials
	daemonConfig []byte
}

func (m *Manager) runBuild(ctx context.Context, job buildJob, phases *buildPhases) error {
	acquiredAt := time.Now()
	live := m.openLiveBuildLog(logReference(job.request))
	lease, err := m.awaitBuilder(ctx, job, live)
	if err != nil {
		m.closeLiveBuildLog(ctx, job, live)
		return m.writeFailedBuildLogs(ctx, job, buildLog{builder: builderLogsOf(err)}, err)
	}
	phases.builder = time.Since(acquiredAt)
	phases.cold = lease.cold
	phases.vm = lease.builder.phases
	phases.daemonReady = lease.builder.readyTime
	solvedAt := time.Now()
	solveCtx, cancelSolve := context.WithTimeout(ctx, m.config.Timeout)
	progress, solveErr := solve(solveCtx, lease.client(), job, live)
	cancelSolve()
	m.closeLiveBuildLog(ctx, job, live)
	phases.solve = time.Since(solvedAt)
	phases.progress = progress
	m.releaseDisk(lease.builder.id)
	lease.finish(ctx, solveErr)
	result := buildLog{progress: progress}
	if solveErr != nil {
		result.builder = readLogs(m.config.Paths, lease.builder.id)
		return m.writeFailedBuildLogs(ctx, job, result, solveErr)
	}
	m.warnCacheExportFailure(ctx, job.request.Image, progress)
	if err := m.writeBuildLogs(ctx, logReference(job.request), job.request.BuildLogUploadURL, result); err != nil {
		m.config.Logger.WarnContext(ctx, "could not deliver the build log of a successful build", "image", job.request.Image, "error", err)
	}
	return nil
}

func (m *Manager) closeLiveBuildLog(ctx context.Context, job buildJob, live *liveBuildLog) {
	if err := live.Close(); err != nil {
		m.config.Logger.WarnContext(ctx, "could not stream the live build log", "image", job.request.Image, "error", err)
	}
}

func (m *Manager) awaitBuilder(ctx context.Context, job buildJob, live io.Writer) (builderLease, error) {
	var waitingSince time.Time
	for {
		released := m.config.Admission.Released()
		lease, err := m.leaseBuilder(ctx, job)
		if err == nil || !admission.IsInsufficient(err) {
			if err == nil && !waitingSince.IsZero() {
				m.config.Logger.InfoContext(ctx, "builder capacity became available", "image", job.request.Image, "waited", time.Since(waitingSince))
			}
			return lease, err
		}
		if waitingSince.IsZero() {
			waitingSince = time.Now()
			m.config.Logger.InfoContext(ctx, "waiting for builder capacity", "image", job.request.Image, "reason", err)
			if _, writeErr := fmt.Fprintf(live, builderWaitNotice, err); writeErr != nil {
				m.config.Logger.WarnContext(ctx, "could not stream the live build log", "image", job.request.Image, "error", writeErr)
			}
		}
		select {
		case <-ctx.Done():
			return builderLease{}, fmt.Errorf("wait for builder capacity: %w", errors.Join(err, context.Cause(ctx)))
		case <-released:
		}
	}
}

func (m *Manager) leaseBuilder(ctx context.Context, job buildJob) (builderLease, error) {
	lease, err := m.builders.acquire(ctx, job.request.Tenant, job.daemonConfig)
	if err != nil {
		return builderLease{}, fmt.Errorf("acquire organization builder: %w", err)
	}
	if err := m.reserveDisk(ctx, lease.builder.id); err != nil {
		lease.finish(ctx, nil)
		return builderLease{}, fmt.Errorf("reserve build disk: %w", err)
	}
	return lease, nil
}

func (m *Manager) writeFailedBuildLogs(ctx context.Context, job buildJob, result buildLog, buildErr error) error {
	if result.progress != "" && !strings.HasSuffix(result.progress, "\n") {
		result.progress += "\n"
	}
	result.progress += "[snapflow] isolated build failed: " + buildErr.Error() + "\n"
	logErr := m.writeBuildLogs(ctx, logReference(job.request), job.request.BuildLogUploadURL, result)
	return errors.Join(fmt.Errorf("isolated build failed: %w", buildErr), logErr)
}

func logReference(request microvm.BuildRequest) string {
	if strings.TrimSpace(request.LogReference) == "" {
		return request.Image
	}
	return request.LogReference
}

func (m *Manager) importOutput(ctx context.Context, workspace buildWorkspace, request microvm.BuildRequest, phases *buildPhases) (images.Record, error) {
	startedAt := time.Now()
	image, err := imageFromOCILayout(workspace.oci)
	if err != nil {
		return images.Record{}, fmt.Errorf("load BuildKit OCI output image: %w", err)
	}
	phases.load = time.Since(startedAt)
	startedAt = time.Now()
	record, err := m.config.Images.ImportImage(ctx, request.Image, image)
	if err != nil {
		return images.Record{}, err
	}
	phases.convert = time.Since(startedAt)
	if !request.PushToInternalRegistry {
		return record, nil
	}
	if request.Registry == nil {
		return images.Record{}, errors.New("internal registry is required when build push is enabled")
	}
	startedAt = time.Now()
	if err := m.config.Images.Push(ctx, image, request.Image, request.Registry); err != nil {
		return images.Record{}, err
	}
	phases.push = time.Since(startedAt)
	return record, nil
}

func newBuilderInstanceID() string {
	return uuid.NewString()
}

func (m *Manager) acquire(ctx context.Context) error {
	select {
	case m.slots <- struct{}{}:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for isolated builder capacity: %w", ctx.Err())
	}
}

func (m *Manager) release() {
	<-m.slots
}

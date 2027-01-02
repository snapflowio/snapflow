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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds/builder"
	"github.com/snapflowio/microvm-go/internal/builds/output"
	"github.com/snapflowio/microvm-go/internal/builds/registry"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/scratch"
	"github.com/snapflowio/microvm-go/internal/images"
	"golang.org/x/sync/errgroup"
)

const (
	contextDirectory    = "context"
	ociDirectory        = "oci"
	definitionDirectory = "definition"
	buildWorkspaceOwner = "build"

	builderWaitNotice = "[snapflow] The machine has no room for the build yet. Waiting for free CPU, memory and disk.\n"
	slotWaitNotice    = "[snapflow] waiting for the running builds on this machine to finish\n"

	buildDiskAllocationPrefix = "__build__:"

	baseImageFailure      = "failed to resolve source metadata"
	baseImageTokenFailure = "failed to fetch anonymous token"
	baseImageLoginFailure = "authorization failed"
	privateBaseImageHint  = "; check the name of this image, and add a registry login if it is private"
)

var errBuildTimedOut = errors.New("the build reached its time limit")

type Manager struct {
	config      Config
	builders    *builder.Pool
	slots       chan struct{}
	readerSlots chan struct{}
	diskMu      sync.Mutex
	diskHolds   map[string]*diskHold
}

func NewManager(config Config) (*Manager, error) {
	if config.VMs == nil {
		return nil, errors.New("isolated builder VMs are required")
	}
	if config.Scratch == nil {
		return nil, errors.New("build scratch disk is required")
	}
	config = config.Normalize()
	registry.KeepRegistryTokensIn(config.Paths)
	return &Manager{
		config: config,
		builders: builder.NewPool(builder.Config{
			BuilderImage: config.BuilderImage, Paths: config.Paths, Admission: config.Admission,
			Filesystems: config.Filesystems, VMs: config.VMs, Logger: config.Logger,
		}),
		slots:       make(chan struct{}, config.MaxConcurrent),
		readerSlots: make(chan struct{}, maxConcurrentReads),
		diskHolds:   make(map[string]*diskHold),
	}, nil
}

func (m *Manager) Run(ctx context.Context) {
	m.builders.Run(ctx)
}

func (m *Manager) EvictCache(ctx context.Context, usedBefore time.Time) (diskusage.Reclaimed, bool, error) {
	return m.builders.EvictState(ctx, usedBefore)
}

func (m *Manager) UnreportedAllocations() []string {
	var ids []string
	for _, builderID := range m.builders.Unreported() {
		ids = append(ids, builderID, buildDiskAllocationPrefix+builderID)
	}
	return ids
}

type buildWorkspace struct {
	*scratch.Workspace
	context    string
	definition string
	oci        string
}

func (m *Manager) openWorkspace(ctx context.Context) (buildWorkspace, error) {
	opened, err := m.config.Scratch.Open(ctx, buildWorkspaceOwner, 0)
	if err != nil {
		return buildWorkspace{}, err
	}
	workspace := buildWorkspace{
		Workspace:  opened,
		context:    filepath.Join(opened.Path(), contextDirectory),
		definition: filepath.Join(opened.Path(), definitionDirectory),
		oci:        filepath.Join(opened.Path(), ociDirectory),
	}
	if err := os.Mkdir(workspace.context, fileio.PrivateDirectory); err != nil {
		return buildWorkspace{}, errors.Join(fmt.Errorf("create build context: %w", err), workspace.Close())
	}
	return workspace, nil
}

func (m *Manager) Build(ctx context.Context, request microvm.BuildRequest) (record images.Record, resultErr error) {
	if strings.TrimSpace(request.Image) == "" {
		return images.Record{}, errors.New("build image reference is required")
	}
	if strings.TrimSpace(request.Tenant) == "" {
		return images.Record{}, errors.New("build tenant is required")
	}
	if request.PushToInternalRegistry && request.Registry == nil {
		return images.Record{}, errors.New("internal registry is required when build push is enabled")
	}
	releaseSlot, err := m.occupySlot(ctx, m.slots, request)
	if err != nil {
		return images.Record{}, err
	}
	defer releaseSlot()

	startedAt := time.Now()
	phases := buildPhases{}
	workspace, err := m.openWorkspace(ctx)
	if err != nil {
		return images.Record{}, err
	}
	defer func() { resultErr = errors.Join(resultErr, workspace.Close()) }()
	mirror, err := registry.ResolveMirror(request.MirrorRegistry, m.config.MachineGateway)
	if err != nil {
		return images.Record{}, err
	}
	credentials, err := registry.NewCredentials(request.SourceRegistries, mirror)
	if err != nil {
		return images.Record{}, err
	}
	daemonConfig, err := mirror.DaemonConfig()
	if err != nil {
		return images.Record{}, err
	}
	job := buildJob{size: m.config.buildSize(), workspace: workspace, request: request, credentials: credentials, daemonConfig: daemonConfig, namedPaths: definedPaths(request.Definition)}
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
	size         builder.Size
	workspace    buildWorkspace
	request      microvm.BuildRequest
	credentials  registry.Credentials
	daemonConfig []byte
	namedPaths   []string
}

func (m *Manager) runBuild(ctx context.Context, job buildJob, phases *buildPhases) error {
	acquiredAt := time.Now()
	logs := output.NewLiveLog(job.request)
	lease, err := m.awaitBuilder(ctx, job, logs)
	if err != nil {
		m.reportBuilderStart(ctx, err)
		return m.failBuild(ctx, job, logs, err)
	}
	phases.builder = time.Since(acquiredAt)
	phases.cold = lease.Cold
	phases.vm = lease.Builder.Phases
	phases.daemonReady = lease.Builder.ReadyTime
	solvedAt := time.Now()
	solveCtx, cancelSolve := context.WithTimeoutCause(ctx, m.timeout(job.request), errBuildTimedOut)
	solveErr := buildRun{config: m.config, daemon: lease.Client(), job: job, log: logs, phases: phases}.build(solveCtx)
	solveErr = m.solveFailure(solveCtx, job.request, solveErr)
	cancelSolve()
	phases.solve = time.Since(solvedAt)
	m.releaseDisk(lease.Builder.ID)
	lease.Finish(ctx, solveErr)
	if solveErr != nil {
		return m.failBuild(ctx, job, logs, solveErr)
	}
	m.finishLog(ctx, job, logs)
	return nil
}

func (m *Manager) timeout(request microvm.BuildRequest) time.Duration {
	if request.Timeout > 0 {
		return request.Timeout
	}
	return m.config.Timeout
}

func (m *Manager) solveFailure(ctx context.Context, request microvm.BuildRequest, err error) error {
	if err == nil {
		return nil
	}
	if errors.Is(context.Cause(ctx), errBuildTimedOut) {
		return microvm.Errorf(microvm.CodeBuildTimedOut, sourcetree.OperationBuildImage, "the build did not finish within %s", m.timeout(request))
	}
	if ctx.Err() != nil {
		return fmt.Errorf("the build was canceled: %w", ctx.Err())
	}
	message, redactErr := output.RedactText(err.Error(), output.SensitiveValues(request))
	if redactErr != nil {
		return fmt.Errorf("remove build values from the build error: %w", redactErr)
	}
	code, coded := microvm.CodeOf(err)
	if !coded {
		code = microvm.CodeBuildFailed
	}
	return microvm.Errorf(code, "", "%s%s", message, baseImageHint(message))
}

func baseImageHint(message string) string {
	if !strings.Contains(message, baseImageFailure) && !strings.Contains(message, baseImageTokenFailure) {
		return ""
	}
	for _, denied := range []string{http.StatusText(http.StatusUnauthorized), http.StatusText(http.StatusForbidden), baseImageLoginFailure} {
		if strings.Contains(message, denied) {
			return privateBaseImageHint
		}
	}
	return ""
}

func (m *Manager) reportBuilderStart(ctx context.Context, err error) {
	var failure *builder.StartError
	if errors.As(err, &failure) {
		m.config.Logger.ErrorContext(ctx, "builder did not start", "error", err, "console", failure.Logs.Application, "vmm", failure.Logs.VMM)
	}
}

func (m *Manager) failBuild(ctx context.Context, job buildJob, logs output.LiveLog, buildErr error) error {
	m.finishLog(ctx, job, logs)
	m.writeBuildLog(ctx, job, logs, fmt.Sprintf(buildFailureNotice, buildErr))
	m.finishLog(ctx, job, logs)
	return fmt.Errorf("isolated build failed: %w", buildErr)
}

func (m *Manager) finishLog(ctx context.Context, job buildJob, logs output.LiveLog) {
	if err := logs.Finish(); err != nil {
		m.config.Logger.WarnContext(ctx, "could not finish the build log", "image", job.request.Image, "error", err)
	}
}

func (m *Manager) awaitBuilder(ctx context.Context, job buildJob, live io.Writer) (builder.Lease, error) {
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
			m.writeBuildLog(ctx, job, live, builderWaitNotice)
		}
		select {
		case <-ctx.Done():
			return builder.Lease{}, fmt.Errorf("wait for builder capacity: %w", errors.Join(err, context.Cause(ctx)))
		case <-released:
		}
	}
}

func (m *Manager) leaseBuilder(ctx context.Context, job buildJob) (builder.Lease, error) {
	lease, err := m.builders.Acquire(ctx, builder.Request{
		Tenant: job.request.Tenant, Size: job.size, DaemonConfig: job.daemonConfig, Reserved: job.request.CapacityReserved,
	})
	if err != nil {
		return builder.Lease{}, fmt.Errorf("acquire organization builder: %w", err)
	}
	if err := m.reserveDisk(ctx, lease.Builder.ID); err != nil {
		lease.Finish(ctx, nil)
		return builder.Lease{}, fmt.Errorf("reserve build disk: %w", err)
	}
	return lease, nil
}

func (m *Manager) importOutput(ctx context.Context, workspace buildWorkspace, request microvm.BuildRequest, phases *buildPhases) (images.Record, error) {
	startedAt := time.Now()
	image, err := output.ImageFromOCILayout(workspace.oci)
	if err != nil {
		return images.Record{}, fmt.Errorf("load BuildKit OCI output image: %w", err)
	}
	if image, err = output.WithoutBuildValues(image, request); err != nil {
		return images.Record{}, err
	}
	phases.load = time.Since(startedAt)
	startedAt = time.Now()
	var record images.Record
	group, groupCtx := errgroup.WithContext(ctx)
	group.Go(func() error {
		imported, importErr := m.config.Images.ImportImage(groupCtx, request.Image, image)
		record = imported
		phases.convert = time.Since(startedAt)
		return importErr
	})
	if request.PushToInternalRegistry {
		group.Go(func() error {
			pushErr := m.config.Images.Push(groupCtx, image, request.Image, request.Registry)
			phases.push = time.Since(startedAt)
			return pushErr
		})
	}
	if err := group.Wait(); err != nil {
		return images.Record{}, err
	}
	return record, nil
}

func (m *Manager) occupySlot(ctx context.Context, slots chan struct{}, request microvm.BuildRequest) (func(), error) {
	if request.CapacityReserved {
		return func() {}, nil
	}
	release := func() { <-slots }
	select {
	case slots <- struct{}{}:
		return release, nil
	default:
	}
	logs := output.NewLiveLog(request)
	m.writeBuildLog(ctx, buildJob{request: request}, logs, slotWaitNotice)
	m.finishLog(ctx, buildJob{request: request}, logs)
	select {
	case slots <- struct{}{}:
		return release, nil
	case <-ctx.Done():
		return nil, fmt.Errorf("wait for isolated builder capacity: %w", ctx.Err())
	}
}

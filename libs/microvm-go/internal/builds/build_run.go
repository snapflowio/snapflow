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
	"slices"
	"time"

	"github.com/moby/buildkit/client"
	"github.com/moby/buildkit/client/llb"
	"github.com/moby/buildkit/session"
	"github.com/moby/buildkit/session/secrets/secretsprovider"
	"github.com/moby/buildkit/util/progress/progressui"
	ocispec "github.com/opencontainers/image-spec/specs-go/v1"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
	"golang.org/x/sync/errgroup"
)

const (
	contextMount           = "context"
	dockerfileMount        = "dockerfile"
	ociMediaTypesAttribute = "oci-mediatypes"
	compressionAttribute   = "compression"
	zstdLayers             = "zstd"
	enabledAttribute       = "true"
)

type buildRun struct {
	config Config
	daemon *client.Client
	job    buildJob
	log    io.Writer
	phases *buildPhases
}

func (run buildRun) build(ctx context.Context) error {
	startedAt := time.Now()
	if err := run.loadSource(ctx); err != nil {
		return err
	}
	run.phases.context = time.Since(startedAt)
	switch run.job.request.Definition.Kind {
	case microvm.BuildKindHeroku:
		return run.buildWithBuildpacks(ctx, buildpackBuilder{
			image: microvm.BuildHerokuBuilderImage, runImage: microvm.BuildHerokuRunImage, user: herokuBuilderUser,
		})
	case microvm.BuildKindPaketo:
		return run.buildWithBuildpacks(ctx, buildpackBuilder{
			image: microvm.BuildPaketoBuilderImage, runImage: microvm.BuildPaketoRunImage, user: paketoBuilderUser,
		})
	default:
		plan, err := run.plan(ctx)
		if err != nil {
			return err
		}
		return run.buildImage(ctx, plan, run.job.workspace.oci)
	}
}

func (run buildRun) loadSource(ctx context.Context) error {
	if err := run.loadContexts(ctx); err != nil {
		return err
	}
	if git := run.job.request.Source.Git; git != nil {
		if err := run.fetchGit(ctx, *git); err != nil {
			return err
		}
	}
	if err := run.saveDockerfile(); err != nil {
		return err
	}
	return run.applyPatches()
}

func (run buildRun) plan(ctx context.Context) (solvePlan, error) {
	switch kind := run.job.request.Definition.Kind; kind {
	case microvm.BuildKindDockerfile, "":
		return run.planDockerfile()
	case microvm.BuildKindStatic:
		return run.planStatic()
	case microvm.BuildKindNixpacks:
		return run.planNixpacks(ctx)
	case microvm.BuildKindRailpack:
		return run.planRailpack(ctx)
	default:
		return solvePlan{}, microvm.Errorf(microvm.CodeInvalidRequest, sourcetree.OperationBuildImage, "unknown build kind %q", kind)
	}
}

func (run buildRun) buildImage(ctx context.Context, plan solvePlan, destination string) (returnErr error) {
	mounts, err := plan.localMounts()
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, mounts.close()) }()
	options := client.SolveOpt{
		Frontend:      plan.frontend,
		FrontendAttrs: plan.attributes,
		LocalMounts:   mounts.trees,
		Session:       []session.Attachable{secretsprovider.FromMap(plan.secrets)},
	}
	return run.receive(ctx, nil, options, client.ExportEntry{
		Type: client.ExporterOCI,
		Attrs: map[string]string{
			ociMediaTypesAttribute: enabledAttribute,
			compressionAttribute:   zstdLayers,
		},
	}, destination, run.imageLimits())
}

func (run buildRun) imageLimits() sourcetree.ArchiveLimits {
	return sourcetree.ArchiveLimits{
		Subject: sourcetree.ImageSubject,
		Bytes:   run.config.imageBytes(),
		Entries: run.config.MaxContextEntries,
	}
}

func (run buildRun) export(ctx context.Context, state llb.State, options client.SolveOpt, destination string, limits sourcetree.ArchiveLimits) error {
	definition, err := marshalState(ctx, state)
	if err != nil {
		return err
	}
	return run.receive(ctx, definition, options, client.ExportEntry{Type: client.ExporterTar}, destination, limits)
}

func marshalState(ctx context.Context, state llb.State) (*llb.Definition, error) {
	platform := imageref.MachinePlatform()
	definition, err := state.Marshal(ctx, llb.Platform(ocispec.Platform{OS: platform.OS, Architecture: platform.Architecture, Variant: platform.Variant}))
	if err != nil {
		return nil, fmt.Errorf("encode the build step: %w", err)
	}
	return definition, nil
}

func (run buildRun) receive(
	ctx context.Context,
	definition *llb.Definition,
	options client.SolveOpt,
	export client.ExportEntry,
	destination string,
	limits sourcetree.ArchiveLimits,
) error {
	reader, writer := io.Pipe()
	export.Output = func(map[string]string) (io.WriteCloser, error) { return writer, nil }
	options.Exports = []client.ExportEntry{export}
	options.Session = append(slices.Clone(options.Session), run.job.credentials.Attachable())
	options.Internal = true
	expansion := &sourcetree.ArchiveExpansion{ArchiveLimits: limits, Claim: func(bytes int64) error { return run.job.workspace.Claim(ctx, bytes) }}
	extracted := make(chan error, 1)
	go func() {
		err := sourcetree.ExtractTarStream(reader, destination, expansion)
		reader.CloseWithError(err)
		extracted <- err
	}()
	solveErr := run.solve(ctx, definition, options)
	writer.CloseWithError(solveErr)
	extractErr := <-extracted
	if solveErr == nil {
		return extractErr
	}
	if extractErr != nil && !errors.Is(extractErr, solveErr) && ctx.Err() == nil {
		return extractErr
	}
	return solveErr
}

func (run buildRun) solve(ctx context.Context, definition *llb.Definition, options client.SolveOpt) error {
	display, err := progressui.NewDisplay(run.log, progressui.PlainMode)
	if err != nil {
		return fmt.Errorf("open build progress log: %w", err)
	}
	reported, displayed := make(chan *client.SolveStatus), make(chan *client.SolveStatus)
	displayEnded := make(chan struct{})
	group, groupCtx := errgroup.WithContext(ctx)
	group.Go(func() error {
		_, solveErr := run.daemon.Solve(groupCtx, definition, options, reported)
		return solveErr
	})
	group.Go(func() error {
		defer close(displayed)
		for status := range reported {
			run.phases.observe(status)
			select {
			case displayed <- status:
			case <-displayEnded:
			}
		}
		return nil
	})
	group.Go(func() error {
		defer close(displayEnded)
		_, displayErr := display.UpdateFrom(context.WithoutCancel(ctx), displayed)
		return displayErr
	})
	return group.Wait()
}

func (run buildRun) applyPatches() error {
	patches := run.job.request.Patches
	if len(patches) == 0 {
		return nil
	}
	if _, err := fmt.Fprintf(run.log, sourcetree.PatchesNotice, len(patches)); err != nil {
		return fmt.Errorf("write the patches to the build log: %w", err)
	}
	for _, patch := range patches {
		outcome, err := run.tree().Patch(patch)
		if err != nil {
			return err
		}
		if _, err := fmt.Fprintf(run.log, sourcetree.PatchNotice, fmt.Sprintf(outcome, patch.Path)); err != nil {
			return fmt.Errorf("write the patch of %s to the build log: %w", patch.Path, err)
		}
	}
	return nil
}

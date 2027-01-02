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
	_ "embed"
	"errors"
	"maps"
	"path"
	"path/filepath"
	"slices"

	"github.com/moby/buildkit/client"
	"github.com/moby/buildkit/client/llb"
	"github.com/moby/buildkit/session"
	"github.com/moby/buildkit/session/secrets/secretsprovider"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/builder"
)

const (
	buildpacksRunImage        = "snapflow/run"
	buildpacksAppImage        = "snapflow/app"
	buildpacksLayouts         = "/layout/index.docker.io"
	buildpacksLayoutTag       = "latest"
	buildpacksCacheMount      = "/cache"
	buildpacksCachePrefix     = "buildpacks-"
	buildpacksEnvironment     = "/platform/env"
	buildpacksEnvironmentMode = 0o444
	buildpacksRunMount        = "run-image"
	buildpacksRunDirectory    = "run-image"
	buildpacksUser            = "root"
	herokuBuilderUser         = "1000"
	paketoBuilderUser         = "1001"
	sourceDateArgument        = "SOURCE_DATE_EPOCH"
	fixedSourceDate           = "0"
)

//go:embed scripts/buildpacks-build.sh
var buildpacksScript string

type buildpackBuilder struct {
	image    string
	runImage string
	user     string
}

func (run buildRun) buildWithBuildpacks(ctx context.Context, stack buildpackBuilder) (returnErr error) {
	definition := run.job.request.Definition
	directory, err := run.buildDirectory()
	if err != nil {
		return err
	}
	environment, skipped := buildEnvironment(definition)
	if err := run.noteSkippedVariables(skipped); err != nil {
		return err
	}
	runImage := filepath.Join(run.job.workspace.Path(), buildpacksRunDirectory)
	if err := run.saveRunImage(ctx, stack.runImage, runImage); err != nil {
		return err
	}
	mounts, err := openLocalMounts(map[string]string{contextMount: directory, buildpacksRunMount: runImage})
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, mounts.close()) }()
	secrets := make(map[string][]byte, len(environment))
	for name, value := range environment {
		secrets[name] = []byte(value)
	}
	return run.export(ctx, buildpacksStep(stack, definition, slices.Sorted(maps.Keys(secrets))), client.SolveOpt{
		LocalMounts: mounts.trees,
		Session:     []session.Attachable{secretsprovider.FromMap(secrets)},
	}, run.job.workspace.oci, run.imageLimits())
}

func (run buildRun) saveRunImage(ctx context.Context, image, destination string) error {
	dockerfile, err := run.writeDefinition("FROM "+image+"\n", "")
	if err != nil {
		return err
	}
	plan := newSolvePlan(dockerfileFrontend, microvm.BuildDefinition{})
	plan.context, plan.dockerfile = dockerfile, dockerfile
	plan.setArguments(map[string]string{sourceDateArgument: fixedSourceDate})
	return run.buildImage(ctx, plan, destination)
}

func buildpacksStep(stack buildpackBuilder, definition microvm.BuildDefinition, variables []string) llb.State {
	output := path.Join(buildpacksLayouts, buildpacksAppImage, buildpacksLayoutTag)
	options := []llb.RunOption{
		llb.WithCustomName("[build] buildpacks"),
		llb.AddEnv(secretInputsArgument, definition.SecretsDigest),
		llb.User(buildpacksUser),
		llb.Args([]string{builder.ShellBinary, planningScriptMount + planningScriptFile, stack.user, output, buildpacksRunImage, buildpacksAppImage}),
	}
	if definition.CleanCache {
		options = append(options, llb.IgnoreCache)
	}
	for _, name := range variables {
		options = append(options, llb.AddSecret(
			path.Join(buildpacksEnvironment, name), llb.SecretID(name), llb.SecretFileOpt(0, 0, buildpacksEnvironmentMode),
		))
	}
	exec := llb.Image(stack.image).Run(options...)
	exec.AddMount(sourceMount, llb.Local(contextMount, llb.WithCustomName("[build] load the source")), llb.Readonly)
	exec.AddMount(planningScriptMount, llb.Scratch().File(llb.Mkfile(planningScriptFile, planningScriptMode, []byte(buildpacksScript))), llb.Readonly)
	exec.AddMount(
		path.Join(buildpacksLayouts, buildpacksRunImage, buildpacksLayoutTag),
		llb.Local(buildpacksRunMount, llb.WithCustomName("[build] load the run image")), llb.Readonly,
	)
	exec.AddMount(buildpacksCacheMount, llb.Scratch(), buildpacksCache(definition)...)
	return exec.AddMount(output, llb.Scratch())
}

func buildpacksCache(definition microvm.BuildDefinition) []llb.MountOption {
	if definition.CleanCache || definition.CacheScope == "" {
		return nil
	}
	id := buildpacksCachePrefix + string(definition.Kind) + "-" + definition.CacheScope
	return []llb.MountOption{llb.AsPersistentCacheDir(id, llb.CacheMountLocked)}
}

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
	"maps"

	"github.com/google/uuid"
	"github.com/moby/buildkit/client/llb"
	"github.com/snapflowio/microvm-go"
)

const (
	gatewayFrontend         = "gateway.v0"
	frontendSourceAttribute = "source"
	railpackPlanFile        = "railpack-plan.json"
	railpackCacheArgument   = "cache-key"
	railpackSecretsArgument = "secrets-hash"
	railpackOutputVariable  = "RAILPACK_SPA_OUTPUT_DIR"
)

//go:embed scripts/railpack-plan.sh
var railpackPlanScript string

func (run buildRun) planRailpack(ctx context.Context) (solvePlan, error) {
	definition := run.job.request.Definition
	directory, err := run.buildDirectory()
	if err != nil {
		return solvePlan{}, err
	}
	if err := run.noteDockerfile(); err != nil {
		return solvePlan{}, err
	}
	environment, skipped := buildEnvironment(definition)
	if err := run.noteSkippedVariables(skipped); err != nil {
		return solvePlan{}, err
	}
	if _, chosen := environment[railpackOutputVariable]; definition.PublishDirectory != "" && !chosen {
		published, err := run.tree().relative(definition.PublishDirectory)
		if err != nil {
			return solvePlan{}, err
		}
		environment = maps.Clone(environment)
		environment[railpackOutputVariable] = published
	}
	if err := run.planInBuilder(ctx, planningStep{
		title:       "[plan] railpack prepare",
		tools:       llb.Image(microvm.BuildRailpackFrontendImage),
		script:      railpackPlanScript,
		environment: environment,
		source:      directory,
		destination: run.job.workspace.definition,
	}); err != nil {
		return solvePlan{}, err
	}
	plan := newSolvePlan(gatewayFrontend, definition)
	plan.context, plan.dockerfile = directory, run.job.workspace.definition
	plan.attributes[frontendSourceAttribute] = microvm.BuildRailpackFrontendImage
	plan.attributes[filenameAttribute] = railpackPlanFile
	plan.setArguments(map[string]string{
		railpackCacheArgument:   cacheMountKey(definition),
		railpackSecretsArgument: definition.SecretsDigest,
	})
	plan.setSecrets(environment)
	return plan, nil
}

func cacheMountKey(definition microvm.BuildDefinition) string {
	if definition.CleanCache {
		return uuid.NewString()
	}
	return definition.CacheScope
}

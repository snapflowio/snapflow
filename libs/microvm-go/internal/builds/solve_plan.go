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
	"maps"
	"path"
	"regexp"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

const (
	dockerfileFrontend    = "dockerfile.v0"
	environmentFileName   = ".env"
	platformAttribute     = "platform"
	filenameAttribute     = "filename"
	targetAttribute       = "target"
	noCacheAttribute      = "no-cache"
	buildArgumentPrefix   = "build-arg:"
	namedContextPrefix    = "context:"
	namedContextImageType = "docker-image://"
)

var variableNamePattern = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)

type solvePlan struct {
	frontend   string
	attributes map[string]string
	context    string
	dockerfile string
	secrets    map[string][]byte
}

func newSolvePlan(frontend string, definition microvm.BuildDefinition) solvePlan {
	attributes := map[string]string{platformAttribute: imageref.MachinePlatform().String()}
	if definition.CleanCache {
		attributes[noCacheAttribute] = ""
	}
	return solvePlan{frontend: frontend, attributes: attributes, secrets: make(map[string][]byte)}
}

func (plan solvePlan) setArguments(arguments map[string]string) {
	for name, value := range arguments {
		plan.attributes[buildArgumentPrefix+name] = value
	}
}

func (plan solvePlan) setSecrets(secrets map[string]string) {
	for name, value := range secrets {
		plan.secrets[name] = []byte(value)
	}
}

func (plan solvePlan) localMounts() (localMounts, error) {
	return openLocalMounts(map[string]string{contextMount: plan.context, dockerfileMount: plan.dockerfile})
}

func (run buildRun) dockerfilePath() (string, error) {
	definition, tree := run.job.request.Definition, run.tree()
	directory, err := tree.Relative(definition.Directory)
	if err != nil {
		return "", err
	}
	name := definition.DockerfilePath
	if name == "" {
		name = sourcetree.DockerfileName
	}
	return tree.Relative(path.Join(directory, name))
}

func (run buildRun) saveDockerfile() error {
	content := run.job.request.Definition.Dockerfile
	if strings.TrimSpace(content) == "" {
		return nil
	}
	file, err := run.dockerfilePath()
	if err != nil {
		return err
	}
	return run.tree().ReplaceFile(file, content)
}

func (run buildRun) planDockerfile() (solvePlan, error) {
	definition, tree := run.job.request.Definition, run.tree()
	file, err := run.dockerfilePath()
	if err != nil {
		return solvePlan{}, err
	}
	if err := tree.RequireFile(file); err != nil {
		return solvePlan{}, err
	}
	if definition.EnvironmentFile != "" {
		if err := tree.ReplaceFile(path.Join(path.Dir(file), environmentFileName), definition.EnvironmentFile); err != nil {
			return solvePlan{}, err
		}
	}
	contextPath := path.Dir(file)
	if definition.ContextPath != "" {
		if contextPath, err = tree.Relative(definition.ContextPath); err != nil {
			return solvePlan{}, err
		}
	}
	plan := newSolvePlan(dockerfileFrontend, definition)
	if plan.context, err = tree.Directory(contextPath); err != nil {
		return solvePlan{}, err
	}
	plan.dockerfile = tree.Root
	plan.attributes[filenameAttribute] = file
	if definition.Target != "" {
		plan.attributes[targetAttribute] = definition.Target
	}
	plan.setArguments(definition.Variables)
	plan.setArguments(definition.Arguments)
	plan.setSecrets(definition.Secrets)
	return plan, run.refreshSecretSteps(&plan, file)
}

func (run buildRun) tree() sourcetree.Tree {
	return sourcetree.Tree{Root: run.job.workspace.context}
}

func (run buildRun) buildDirectory() (string, error) {
	tree := run.tree()
	relative, err := tree.Relative(run.job.request.Definition.Directory)
	if err != nil {
		return "", err
	}
	return tree.Directory(relative)
}

func buildEnvironment(definition microvm.BuildDefinition) (environment map[string]string, skipped []string) {
	values := maps.Clone(definition.Variables)
	if values == nil {
		values = make(map[string]string)
	}
	maps.Copy(values, definition.Arguments)
	maps.Copy(values, definition.Secrets)
	return usableVariables(values)
}

func usableVariables(values map[string]string) (usable map[string]string, skipped []string) {
	usable = make(map[string]string, len(values))
	for name, value := range values {
		if variableNamePattern.MatchString(name) {
			usable[name] = value
		} else {
			skipped = append(skipped, name)
		}
	}
	return usable, skipped
}

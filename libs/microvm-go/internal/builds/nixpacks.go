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
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"path"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"

	"github.com/moby/buildkit/client/llb"
	"github.com/moby/buildkit/frontend/dockerfile/parser"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
)

const (
	nixpacksDirectory       = ".nixpacks"
	nixpacksPlanFile        = "plan.json"
	nixpacksArchive         = "/nixpacks.tar.gz"
	nixpacksBinaryDirectory = "/usr/local/bin/"
	nixpacksConfigPrefix    = "NIXPACKS_"
	nixpacksGoVariable      = "CGO_ENABLED"
	nixpacksAppDirectory    = "/app"
	nixpacksBuildStage      = "0"
	nixpacksCacheFlag       = "--cache-key="
	nixpacksNoCacheFlag     = "--no-cache"
	architectureAMD64       = "amd64"
	machineAMD64            = "x86_64"
	machineARM64            = "aarch64"
	runInstruction          = "run"
	environmentInstruction  = "env"
)

//go:embed scripts/nixpacks-plan.sh
var nixpacksPlanScript string

type nixpacksPlan struct {
	Variables map[string]string `json:"variables"`
}

func nixpacksTools() llb.State {
	machine, checksum := machineARM64, microvm.BuildNixpacksArchiveDigestARM64
	if runtime.GOARCH == architectureAMD64 {
		machine, checksum = machineAMD64, microvm.BuildNixpacksArchiveDigestAMD64
	}
	archive := llb.HTTP(
		fmt.Sprintf(microvm.BuildNixpacksArchiveURLFormat, machine),
		llb.Checksum(digest.Digest(checksum)), llb.Filename(path.Base(nixpacksArchive)),
	)
	return llb.Image(microvm.BuildGitImage).File(llb.Copy(archive, nixpacksArchive, nixpacksBinaryDirectory, &llb.CopyInfo{
		AttemptUnpack: true, CreateDestPath: true,
	}))
}

func nixpacksConfiguration(environment map[string]string) map[string]string {
	configuration := make(map[string]string)
	for name, value := range environment {
		if strings.HasPrefix(name, nixpacksConfigPrefix) || name == nixpacksGoVariable {
			configuration[name] = value
		}
	}
	return configuration
}

func (run buildRun) planNixpacks(ctx context.Context) (solvePlan, error) {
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
	configuration := nixpacksConfiguration(environment)
	cacheFlag := nixpacksNoCacheFlag
	if key := cacheMountKey(definition); !definition.CleanCache && key != "" {
		cacheFlag = nixpacksCacheFlag + key
	}
	generated := filepath.Join(directory, nixpacksDirectory)
	if err := run.planInBuilder(ctx, planningStep{
		title:       "[plan] nixpacks",
		tools:       nixpacksTools(),
		script:      nixpacksPlanScript,
		flags:       []string{strconv.FormatBool(definition.PublishDirectory != ""), cacheFlag},
		environment: configuration,
		source:      directory,
		destination: generated,
	}); err != nil {
		return solvePlan{}, err
	}
	variables, err := nixpacksVariables(generated)
	if err != nil {
		return solvePlan{}, err
	}
	secrets := maps.Clone(environment)
	maps.DeleteFunc(secrets, func(name, _ string) bool {
		_, configured := configuration[name]
		return configured
	})
	dockerfile, err := run.nixpacksDockerfile(generated, secrets)
	if err != nil {
		return solvePlan{}, err
	}
	plan := newSolvePlan(dockerfileFrontend, definition)
	plan.context = directory
	if plan.dockerfile, err = run.writeDefinition(dockerfile, ""); err != nil {
		return solvePlan{}, err
	}
	plan.pinImage(microvm.BuildNixpacksUbuntuBaseReference, microvm.BuildNixpacksUbuntuBaseDigest)
	plan.pinImage(microvm.BuildNixpacksDebianBaseReference, microvm.BuildNixpacksDebianBaseDigest)
	plan.setArguments(variables)
	plan.setSecrets(secrets)
	return plan, nil
}

func (plan solvePlan) pinImage(reference, imageDigest string) {
	plan.attributes[namedContextPrefix+reference] = namedContextImageType + reference + "@" + imageDigest
}

func nixpacksVariables(generated string) (map[string]string, error) {
	content, err := readPlanFile(generated, nixpacksPlanFile)
	if err != nil {
		return nil, err
	}
	var plan nixpacksPlan
	if err := json.Unmarshal(content, &plan); err != nil {
		return nil, fmt.Errorf("decode the nixpacks plan: %w", err)
	}
	return plan.Variables, nil
}

func (run buildRun) nixpacksDockerfile(generated string, secrets map[string]string) (string, error) {
	definition := run.job.request.Definition
	content, err := readPlanFile(generated, sourcetree.DockerfileName)
	if err != nil {
		return "", err
	}
	dockerfile, err := withBuildSecrets(content, slices.Sorted(maps.Keys(secrets)), definition.SecretsDigest)
	if err != nil || definition.PublishDirectory == "" {
		return dockerfile, err
	}
	published, err := run.tree().Relative(definition.PublishDirectory)
	if err != nil {
		return "", err
	}
	stage, err := staticSiteStage(nixpacksBuildStage, path.Join(nixpacksAppDirectory, published), definition.SinglePageApp)
	if err != nil {
		return "", err
	}
	return dockerfile + "\n" + stage, nil
}

func withBuildSecrets(dockerfile []byte, names []string, secretsDigest string) (string, error) {
	if len(names) == 0 {
		return string(dockerfile), nil
	}
	parsed, err := parser.Parse(bytes.NewReader(dockerfile))
	if err != nil {
		return "", fmt.Errorf("parse the generated Dockerfile: %w", err)
	}
	var mounts strings.Builder
	for _, name := range names {
		fmt.Fprintf(&mounts, "--mount=type=secret,id=%[1]s,env=%[1]s ", name)
	}
	lines := strings.Split(string(dockerfile), "\n")
	environmentLine := 0
	for _, instruction := range parsed.AST.Children {
		index := instruction.StartLine - 1
		switch strings.ToLower(instruction.Value) {
		case runInstruction:
			keyword := len(runInstruction)
			lines[index] = lines[index][:keyword] + " " + mounts.String() + strings.TrimLeft(lines[index][keyword:], " ")
		case environmentInstruction:
			if environmentLine == 0 {
				environmentLine = instruction.EndLine
			}
		}
	}
	if environmentLine == 0 {
		return "", errors.New("the generated Dockerfile sets no variables")
	}
	return strings.Join(slices.Insert(lines, environmentLine, secretInputsLine(secretsDigest)), "\n"), nil
}

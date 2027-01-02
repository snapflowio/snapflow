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
	"errors"
	"fmt"
	"io/fs"
	"slices"
	"strings"

	"github.com/moby/buildkit/frontend/dockerfile/parser"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
)

const (
	secretInputsArgument = "SNAPFLOW_BUILD_INPUTS"
	mountFlagPrefix      = "--mount="
	mountFieldSeparator  = ","
	secretMountField     = "type=secret"
)

func secretInputsLine(secretsDigest string) string {
	return fmt.Sprintf("ARG %s=%s", secretInputsArgument, secretsDigest)
}

func (run buildRun) refreshSecretSteps(plan *solvePlan, file string) error {
	definition := run.job.request.Definition
	if len(definition.Secrets) == 0 || definition.SecretsDigest == "" {
		return nil
	}
	content, err := readPlanFile(run.tree().Root, file)
	if err != nil {
		return err
	}
	dockerfile, changed := withSecretInputs(content, definition.SecretsDigest)
	if !changed {
		return nil
	}
	ignore, err := readPlanFile(run.tree().Root, file+dockerfileIgnoreSuffix)
	if err != nil && !errors.Is(err, fs.ErrNotExist) {
		return err
	}
	if plan.dockerfile, err = run.writeDefinition(dockerfile, string(ignore)); err != nil {
		return err
	}
	plan.attributes[filenameAttribute] = sourcetree.DockerfileName
	return nil
}

func withSecretInputs(dockerfile []byte, secretsDigest string) (content string, changed bool) {
	parsed, err := parser.Parse(bytes.NewReader(dockerfile))
	if err != nil {
		return "", false
	}
	lines := strings.Split(string(dockerfile), "\n")
	for _, instruction := range slices.Backward(parsed.AST.Children) {
		if strings.EqualFold(instruction.Value, runInstruction) && slices.ContainsFunc(instruction.Flags, mountsSecret) {
			lines = slices.Insert(lines, instruction.StartLine-1, secretInputsLine(secretsDigest))
			changed = true
		}
	}
	return strings.Join(lines, "\n"), changed
}

func mountsSecret(flag string) bool {
	mount, found := strings.CutPrefix(flag, mountFlagPrefix)
	return found && slices.Contains(strings.Split(mount, mountFieldSeparator), secretMountField)
}

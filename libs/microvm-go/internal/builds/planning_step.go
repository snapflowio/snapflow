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
	"maps"
	"os"
	"path"
	"slices"

	"github.com/moby/buildkit/client"
	"github.com/moby/buildkit/client/llb"
	"github.com/moby/buildkit/session"
	"github.com/moby/buildkit/session/secrets/secretsprovider"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/builder"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	planMount            = "/plan"
	mountedFilesMount    = "mounted-files"
	mountedFilesPath     = "/files"
	planningScriptMount  = "/snapflow"
	planningScriptFile   = "/plan.sh"
	planningScriptMode   = 0o500
	environmentFlag      = "--env"
	maximumPlanBytes     = 16 << 20
	maximumPlanEntries   = 4096
	skippedVariableNotes = "[snapflow] these variables have a name the builder cannot use and are not available in the build: %v\n"
	dockerfileNote       = "[snapflow] the source has a Dockerfile at %s; to build with it, choose the Dockerfile build type\n"
)

type planningStep struct {
	title       string
	tools       llb.State
	script      string
	flags       []string
	environment map[string]string
	source      string
	files       string
	destination string
}

func (run buildRun) planInBuilder(ctx context.Context, step planningStep) (returnErr error) {
	directories := map[string]string{contextMount: step.source}
	if step.files != "" {
		directories[mountedFilesMount] = step.files
	}
	mounts, err := openLocalMounts(directories)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, mounts.close()) }()
	names := slices.Sorted(maps.Keys(step.environment))
	arguments := append([]string{builder.ShellBinary, planningScriptMount + planningScriptFile}, step.flags...)
	options := []llb.RunOption{llb.IgnoreCache, llb.WithCustomName(step.title)}
	secrets := make(map[string][]byte, len(names))
	for _, name := range names {
		arguments = append(arguments, environmentFlag, name)
		options = append(options, llb.AddSecret(name, llb.SecretAsEnv(true)))
		secrets[name] = []byte(step.environment[name])
	}
	exec := step.tools.Run(append(options, llb.Args(arguments))...)
	exec.AddMount(sourceMount, llb.Local(contextMount, llb.WithCustomName("[plan] load the source")), llb.Readonly)
	if step.files != "" {
		exec.AddMount(mountedFilesPath, llb.Local(mountedFilesMount, llb.WithCustomName("[plan] load the mounted files")), llb.Readonly)
	}
	exec.AddMount(planningScriptMount, llb.Scratch().File(llb.Mkfile(planningScriptFile, planningScriptMode, []byte(step.script))), llb.Readonly)
	planned := exec.AddMount(planMount, llb.Scratch())
	if err := fileio.RemoveAll(step.destination, "build plan directory"); err != nil {
		return err
	}
	return run.export(ctx, planned, client.SolveOpt{
		LocalMounts: mounts.trees,
		Session:     []session.Attachable{secretsprovider.FromMap(secrets)},
	}, step.destination, sourcetree.ArchiveLimits{Subject: sourcetree.PlanSubject, Bytes: maximumPlanBytes, Entries: maximumPlanEntries})
}

func (run buildRun) noteSkippedVariables(skipped []string) error {
	if len(skipped) == 0 {
		return nil
	}
	slices.Sort(skipped)
	_, err := fmt.Fprintf(run.log, skippedVariableNotes, skipped)
	return err
}

func (run buildRun) noteDockerfile() error {
	tree := run.tree()
	directory, err := tree.Relative(run.job.request.Definition.Directory)
	if err != nil {
		return err
	}
	file := path.Join(directory, sourcetree.DockerfileName)
	if err := tree.RequireFile(file); errors.Is(err, microvm.ErrInvalidBuildContext) {
		return nil
	} else if err != nil {
		return err
	}
	_, err = fmt.Fprintf(run.log, dockerfileNote, file)
	return err
}

func readPlanFile(directory, name string) (_ []byte, returnErr error) {
	root, err := os.OpenRoot(directory)
	if err != nil {
		return nil, fmt.Errorf("open the build plan: %w", err)
	}
	defer func() { returnErr = sourcetree.JoinClose(returnErr, root, "build plan") }()
	file, err := root.Open(name)
	if err != nil {
		return nil, fmt.Errorf("open the build plan file %s: %w", name, err)
	}
	defer func() { returnErr = sourcetree.JoinClose(returnErr, file, "build plan file") }()
	content, err := io.ReadAll(io.LimitReader(file, maximumPlanBytes))
	if err != nil {
		return nil, fmt.Errorf("read the build plan file %s: %w", name, err)
	}
	return content, nil
}

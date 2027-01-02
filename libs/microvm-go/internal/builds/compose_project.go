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
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"maps"
	"os"
	"path"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"

	"github.com/moby/buildkit/client/llb"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/output"
	"github.com/snapflowio/microvm-go/internal/builds/registry"
	"github.com/snapflowio/microvm-go/internal/builds/sourcetree"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/images"
)

const (
	operationPrepareCompose = "read the Compose file"
	composeConfigFile       = "compose.json"
	composeOutputFile       = "compose.log"
	composeFilesLayer       = "files.tar.gz"
	composeSourceBinary     = "/docker-compose"
	composeBinary           = "/usr/local/bin/docker-compose"
	composeBindVolume       = "bind"
	composeEscapedDollar    = "$$"
	composeDollar           = "$"
	composeFailureFallback  = "Docker Compose could not read the file"
	mountedFilesDirectory   = "mounted-files"
)

var composeLogLine = regexp.MustCompile(`^time="[^"]*" level=\w+ msg=(".*")$`)

//go:embed scripts/compose-config.sh
var composeConfigScript string

type composeConfig struct {
	Services map[string]composeService        `json:"services"`
	Configs  map[string]composeFileDefinition `json:"configs"`
	Secrets  map[string]composeFileDefinition `json:"secrets"`
}

type composeService struct {
	Volumes []struct {
		Type   string `json:"type"`
		Source string `json:"source"`
	} `json:"volumes"`
	Configs []composeReference `json:"configs"`
	Secrets []composeReference `json:"secrets"`
	Build   struct {
		Secrets []composeReference `json:"secrets"`
	} `json:"build"`
}

type composeReference struct {
	Source string `json:"source"`
}

type composeFileDefinition struct {
	File string `json:"file"`
}

func composeTools() llb.State {
	return llb.Image(microvm.BuildGitImage).File(
		llb.Copy(llb.Image(microvm.BuildComposeImage), composeSourceBinary, composeBinary, &llb.CopyInfo{CreateDestPath: true}),
	)
}

func (m *Manager) PrepareCompose(ctx context.Context, request microvm.ComposeRequest) (project microvm.ComposeProject, resultErr error) {
	if strings.TrimSpace(request.Tenant) == "" {
		return microvm.ComposeProject{}, errors.New("compose tenant is required")
	}
	if strings.TrimSpace(request.ProjectName) == "" {
		return microvm.ComposeProject{}, errors.New("compose project name is required")
	}
	if strings.TrimSpace(request.FilesImage) == "" || request.Registry == nil {
		return microvm.ComposeProject{}, errors.New("an image and a registry for the mounted files are required")
	}
	mirror, err := registry.ResolveMirror(request.MirrorRegistry, m.config.MachineGateway)
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	daemonConfig, err := mirror.DaemonConfig()
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	credentials, err := registry.NewCredentials(nil, mirror)
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	workspace, err := m.openWorkspace(ctx)
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	defer func() { resultErr = errors.Join(resultErr, workspace.Close()) }()
	job := buildJob{
		size:         readerSize(),
		workspace:    workspace,
		credentials:  credentials,
		daemonConfig: daemonConfig,
		namedPaths:   []string{request.Path},
		request: microvm.BuildRequest{
			Image:            request.ProjectName,
			Log:              request.Log,
			Source:           request.Source,
			Patches:          request.Patches,
			Tenant:           request.Tenant,
			Timeout:          request.Timeout,
			CapacityReserved: request.CapacityReserved,
		},
	}
	project, err = m.readCompose(ctx, job, request)
	if err != nil || project.FilesImage == "" {
		return project, err
	}
	return project, m.storeFilesImage(ctx, job.workspace, request)
}

func (m *Manager) readCompose(ctx context.Context, job buildJob, request microvm.ComposeRequest) (microvm.ComposeProject, error) {
	releaseSlot, err := m.occupySlot(ctx, m.readerSlots, job.request)
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	defer releaseSlot()
	logs := output.NewLiveLog(job.request)
	defer m.finishLog(ctx, job, logs)
	readCtx, cancel := context.WithTimeoutCause(ctx, m.timeout(job.request), errBuildTimedOut)
	defer cancel()
	project, err := m.composeInBuilder(readCtx, job, logs, request)
	if err != nil && errors.Is(context.Cause(readCtx), errBuildTimedOut) {
		return microvm.ComposeProject{}, microvm.Errorf(microvm.CodeBuildTimedOut, operationPrepareCompose, "the Compose file was not read within %s", m.timeout(job.request))
	}
	return project, m.solveFailure(readCtx, job.request, err)
}

func (m *Manager) composeInBuilder(ctx context.Context, job buildJob, logs output.LiveLog, request microvm.ComposeRequest) (microvm.ComposeProject, error) {
	lease, err := m.awaitBuilder(ctx, job, logs)
	if err != nil {
		m.reportBuilderStart(ctx, err)
		return microvm.ComposeProject{}, err
	}
	project, err := buildRun{config: m.config, daemon: lease.Client(), job: job, log: logs, phases: &buildPhases{}}.composeProject(ctx, request)
	m.releaseDisk(lease.Builder.ID)
	lease.Finish(ctx, err)
	return project, err
}

func (m *Manager) storeFilesImage(ctx context.Context, workspace buildWorkspace, request microvm.ComposeRequest) error {
	image, err := images.FromLayerFile(workspace.filesLayer())
	if err != nil {
		return err
	}
	if _, err := m.config.Images.ImportImage(ctx, request.FilesImage, image); err != nil {
		return fmt.Errorf("store the mounted files: %w", err)
	}
	return m.config.Images.Push(ctx, image, request.FilesImage, request.Registry)
}

func (w buildWorkspace) filesLayer() string {
	return filepath.Join(w.Path(), composeFilesLayer)
}

func (run buildRun) composeProject(ctx context.Context, request microvm.ComposeRequest) (microvm.ComposeProject, error) {
	tree := run.tree()
	file, err := tree.Relative(request.Path)
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	if request.Source.Git == nil && len(request.Source.Contexts) == 0 {
		if err := tree.ReplaceFile(file, request.File); err != nil {
			return microvm.ComposeProject{}, err
		}
	}
	if err := run.loadSource(ctx); err != nil {
		return microvm.ComposeProject{}, err
	}
	if err := tree.RequireFile(file); err != nil {
		return microvm.ComposeProject{}, err
	}
	if request.EnvironmentFile != "" {
		if err := tree.ReplaceFile(path.Join(path.Dir(file), environmentFileName), request.EnvironmentFile); err != nil {
			return microvm.ComposeProject{}, err
		}
	}
	files, err := run.writeMountedFiles(request.MountedFiles)
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	environment, skipped := usableVariables(request.Variables)
	if err := run.noteSkippedVariables(skipped); err != nil {
		return microvm.ComposeProject{}, err
	}
	if err := run.planInBuilder(ctx, planningStep{
		title:       "[compose] read " + file,
		tools:       composeTools(),
		script:      composeConfigScript,
		flags:       []string{path.Join(sourceMount, file), request.ProjectName},
		environment: environment,
		source:      tree.Root,
		files:       files,
		destination: run.job.workspace.definition,
	}); err != nil {
		return microvm.ComposeProject{}, err
	}
	return run.readComposeProject(ctx, request)
}

func (run buildRun) writeMountedFiles(files []microvm.ComposeFile) (string, error) {
	if len(files) == 0 {
		return "", nil
	}
	directory := filepath.Join(run.job.workspace.Path(), mountedFilesDirectory)
	if err := os.Mkdir(directory, fileio.PrivateDirectory); err != nil {
		return "", fmt.Errorf("create the directory of the mounted files: %w", err)
	}
	tree := sourcetree.Tree{Root: directory}
	for _, file := range files {
		name, err := tree.Relative(file.Path)
		if err != nil {
			return "", err
		}
		if err := tree.ReplaceFile(name, file.Content); err != nil {
			return "", err
		}
	}
	return directory, nil
}

func (run buildRun) readComposeProject(ctx context.Context, request microvm.ComposeRequest) (microvm.ComposeProject, error) {
	output, err := readPlanFile(run.job.workspace.definition, composeOutputFile)
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	messages := composeMessages(output)
	content, err := readPlanFile(run.job.workspace.definition, composeConfigFile)
	if errors.Is(err, fs.ErrNotExist) {
		if len(messages) == 0 {
			messages = []string{composeFailureFallback}
		}
		return microvm.ComposeProject{}, microvm.Errorf(microvm.CodeInvalidRequest, operationPrepareCompose, "%s", strings.Join(messages, "\n"))
	}
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	var config composeConfig
	if err := json.Unmarshal(content, &config); err != nil {
		return microvm.ComposeProject{}, fmt.Errorf("decode the Compose configuration: %w", err)
	}
	collected, err := run.archiveSources(ctx, config.sources(), sourcetree.Limits{
		Bytes: request.MaximumFileBytes, Entries: run.config.MaxContextEntries, SecretBytes: request.MaximumSecretBytes,
	})
	if err != nil {
		return microvm.ComposeProject{}, err
	}
	project := microvm.ComposeProject{
		Config: content, SourceRoot: sourceMount, Sources: collected.Sources, Warnings: append(messages, collected.Warnings...),
	}
	if collected.Archived {
		project.FilesImage = request.FilesImage
	}
	return project, nil
}

func (run buildRun) archiveSources(ctx context.Context, uses []sourcetree.Use, limits sourcetree.Limits) (sourcetree.Collected, error) {
	file, err := os.OpenFile(run.job.workspace.filesLayer(), os.O_CREATE|os.O_EXCL|os.O_WRONLY, fileio.PrivateFile)
	if err != nil {
		return sourcetree.Collected{}, fmt.Errorf("create the archive of the mounted files: %w", err)
	}
	claim := func(bytes int64) error { return run.job.workspace.Claim(ctx, bytes) }
	collected, err := run.tree().Collect(ctx, uses, limits, claim, file)
	return collected, errors.Join(err, fileio.Close(file, "the archive of the mounted files"))
}

func composeMessages(output []byte) []string {
	var messages []string
	for line := range strings.Lines(string(output)) {
		message := strings.TrimSpace(line)
		if fields := composeLogLine.FindStringSubmatch(message); fields != nil {
			if unquoted, err := strconv.Unquote(fields[1]); err == nil {
				message = unquoted
			}
		}
		if message != "" && !slices.Contains(messages, message) {
			messages = append(messages, message)
		}
	}
	return messages
}

func (config composeConfig) sources() []sourcetree.Use {
	uses := make(map[string]sourcetree.Use)
	for _, service := range config.Services {
		for _, location := range service.mountedFiles(config) {
			if name, inside := composeSourcePath(location); inside {
				uses[name] = sourcetree.Use{Path: name, Mounted: true, BuildSecret: uses[name].BuildSecret}
			}
		}
		for _, reference := range service.Build.Secrets {
			if name, inside := composeSourcePath(config.Secrets[reference.Source].File); inside {
				uses[name] = sourcetree.Use{Path: name, Mounted: uses[name].Mounted, BuildSecret: true}
			}
		}
	}
	return slices.SortedFunc(maps.Values(uses), func(left, right sourcetree.Use) int { return strings.Compare(left.Path, right.Path) })
}

func (service composeService) mountedFiles(config composeConfig) []string {
	var locations []string
	for _, volume := range service.Volumes {
		if volume.Type == composeBindVolume {
			locations = append(locations, volume.Source)
		}
	}
	for _, reference := range service.Configs {
		locations = append(locations, config.Configs[reference.Source].File)
	}
	for _, reference := range service.Secrets {
		locations = append(locations, config.Secrets[reference.Source].File)
	}
	return locations
}

func composeSourcePath(location string) (string, bool) {
	name, inside := strings.CutPrefix(strings.ReplaceAll(location, composeEscapedDollar, composeDollar), sourceMount)
	if !inside || name == "" {
		return sourcetree.ArchiveRootEntry, inside
	}
	return strings.CutPrefix(name, "/")
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"encoding/base64"
	"fmt"
	"io"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func (runtime *Runtime) PrepareCompose(ctx context.Context, request *apiclient.PrepareComposePayload, logs io.Writer) (*apiclient.PrepareComposeResult, string, error) {
	repository, err := snapshotRepository(&request.Registry)
	if err != nil {
		return nil, "", fmt.Errorf("resolve the destination of the mounted files: %w", err)
	}
	project, err := runtime.engine.Images().PrepareCompose(ctx, microvm.ComposeRequest{
		Source: microvm.BuildSource{
			Git: toMicroVMBuildGitSource(request.Git), Contexts: toMicroVMBuildContexts(request.Contexts),
		},
		File:               workload.Optional(request.ComposeFile),
		Path:               request.ComposePath,
		Patches:            toMicroVMBuildPatches(request.Patches),
		ProjectName:        request.ProjectName,
		Variables:          request.Variables,
		EnvironmentFile:    workload.Optional(request.EnvironmentFile),
		MountedFiles:       toMicroVMComposeFiles(request.MountedFiles),
		FilesImage:         repository + "/" + request.FilesImage,
		Registry:           toMicroVMRegistry(ctx, &request.Registry),
		MaximumFileBytes:   int64(request.MaximumFileBytes),
		MaximumSecretBytes: int64(request.MaximumSecretBytes),
		Log:                logs,
		MirrorRegistry:     toMicroVMRegistry(ctx, &request.MirrorRegistry),
		Tenant:             request.OwnerId,
		Timeout:            time.Duration(request.TimeoutSeconds) * time.Second,
		CapacityReserved:   true,
	})
	if err != nil {
		return nil, "", err
	}
	sources := make([]apiclient.ComposeSource, len(project.Sources))
	for index, source := range project.Sources {
		sources[index] = apiclient.ComposeSource{Path: source.Path, Directory: source.Directory, Digest: source.Digest}
		if source.Content != nil {
			content := base64.StdEncoding.EncodeToString(source.Content)
			sources[index].Content = &content
		}
	}
	return &apiclient.PrepareComposeResult{
		Config:     string(project.Config),
		SourceRoot: project.SourceRoot,
		Sources:    sources,
		Warnings:   append([]string{}, project.Warnings...),
	}, project.FilesImage, nil
}

func toMicroVMComposeFiles(files []apiclient.ComposeMountedFile) []microvm.ComposeFile {
	converted := make([]microvm.ComposeFile, len(files))
	for index, file := range files {
		converted[index] = microvm.ComposeFile{Path: file.Path, Content: file.Content}
	}
	return converted
}

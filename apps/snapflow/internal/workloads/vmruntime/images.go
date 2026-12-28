// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/distribution/reference"
	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type ImageInfo struct {
	Reference string
	SizeBytes int64
	Digest    string
}

type ImageDigest struct {
	Digest    string
	SizeBytes int64
}

func snapshotRegistrySchemes() []string {
	return []string{"http", "https"}
}

func (runtime *Runtime) BuildImage(ctx context.Context, request *apiclient.BuildImagePayload, logs io.Writer) (string, error) {
	image := request.Image
	if request.PushToInternalRegistry {
		repository, err := snapshotRepository(request.Registry)
		if err != nil {
			return "", fmt.Errorf("resolve build destination: %w", err)
		}
		image = repository + "/" + strings.TrimPrefix(request.Image, "/")
	}
	if err := runtime.engine.Images().Build(ctx, microvm.BuildRequest{
		Image:            image,
		Log:              logs,
		Registry:         toMicroVMRegistry(ctx, request.Registry),
		SourceRegistries: toMicroVMRegistries(ctx, request.SourceRegistries),
		Source: microvm.BuildSource{
			Git: toMicroVMBuildGitSource(request.Git), Contexts: toMicroVMBuildContexts(request.Contexts),
		},
		Patches:                toMicroVMBuildPatches(request.Patches),
		Definition:             toMicroVMBuildDefinition(&request.Definition),
		Timeout:                time.Duration(request.TimeoutSeconds) * time.Second,
		PushToInternalRegistry: request.PushToInternalRegistry,
		MirrorRegistry:         toMicroVMRegistry(ctx, &request.MirrorRegistry),
		Tenant:                 request.OwnerId,
		CapacityReserved:       request.Reservation != nil,
	}); err != nil {
		return "", err
	}
	return image, nil
}

func toMicroVMBuildPatches(patches []apiclient.BuildSourcePatch) []microvm.BuildPatch {
	result := make([]microvm.BuildPatch, len(patches))
	for index, patch := range patches {
		result[index] = microvm.BuildPatch{Type: microvm.BuildPatchType(patch.Type), Path: patch.FilePath, Content: patch.Content}
	}
	return result
}

func toMicroVMBuildGitSource(source *apiclient.BuildGitSource) *microvm.BuildGitSource {
	if source == nil {
		return nil
	}
	converted := &microvm.BuildGitSource{
		URL: source.Url, Commit: source.Commit, Submodules: source.Submodules, LFS: source.Lfs,
	}
	if http := source.Http; http != nil {
		converted.Authentication = &microvm.BuildGitHTTPAuthentication{
			Username: http.Username, Password: http.Password, ExpiresAt: http.ExpiresAt,
		}
	}
	return converted
}

func toMicroVMBuildDefinition(definition *apiclient.ImageBuildDefinition) microvm.BuildDefinition {
	return microvm.BuildDefinition{
		Kind:             microvm.BuildKind(definition.Kind),
		Directory:        workload.Optional(definition.Directory),
		Dockerfile:       workload.Optional(definition.Dockerfile),
		DockerfilePath:   workload.Optional(definition.DockerfilePath),
		ContextPath:      workload.Optional(definition.ContextPath),
		Target:           workload.Optional(definition.Target),
		PublishDirectory: workload.Optional(definition.PublishDirectory),
		SinglePageApp:    definition.SinglePageApp,
		Variables:        definition.Variables,
		Arguments:        definition.Arguments,
		Secrets:          definition.Secrets,
		SecretsDigest:    workload.Optional(definition.SecretsDigest),
		CacheScope:       workload.Optional(definition.CacheScope),
		CleanCache:       definition.CleanCache,
		EnvironmentFile:  workload.Optional(definition.EnvironmentFile),
	}
}

func toMicroVMBuildContexts(contexts []apiclient.BuildContext) []microvm.BuildContextArchive {
	result := make([]microvm.BuildContextArchive, len(contexts))
	for index, buildContext := range contexts {
		result[index] = microvm.BuildContextArchive{Hash: buildContext.Hash, DownloadURL: buildContext.DownloadUrl}
	}
	return result
}

func (runtime *Runtime) PullImage(ctx context.Context, image string, registry *apiclient.Registry) error {
	return runtime.engine.Images().Pull(ctx, image, runtime.pullRegistry(ctx, image, registry), "")
}

func (runtime *Runtime) pullRegistry(ctx context.Context, image string, registry *apiclient.Registry) *microvm.Registry {
	if registry != nil {
		return toMicroVMRegistry(ctx, registry)
	}
	named, err := reference.ParseNormalizedNamed(image)
	if err != nil || !strings.EqualFold(reference.Domain(named), runtime.guestRegistryHost) {
		return nil
	}
	return runtime.guestRegistry
}

func (runtime *Runtime) PublishImage(ctx context.Context, request *apiclient.PublishSnapshotPayload) error {
	source, destination := request.SourceRef, request.DestinationRef
	if err := runtime.engine.Images().Pull(ctx, source, toMicroVMRegistry(ctx, request.SourceRegistry), ""); err != nil {
		return fmt.Errorf("pull snapshot source %s: %w", source, err)
	}
	if err := runtime.engine.Images().Tag(ctx, source, destination); err != nil {
		return fmt.Errorf("tag snapshot source as %s: %w", destination, err)
	}
	if err := runtime.engine.Images().Push(ctx, destination, toMicroVMRegistry(ctx, &request.DestinationRegistry)); err != nil {
		return fmt.Errorf("push snapshot %s: %w", destination, err)
	}
	return nil
}

func (runtime *Runtime) PrepareTemplate(ctx context.Context, image string, template *apiclient.TemplatePreparation) (string, error) {
	if template == nil {
		return "", errors.New("template preparation specification is required")
	}
	if !runtime.engine.Features().PreparedTemplate {
		return "", nil
	}
	capabilities, err := toMicroVMCapabilities(template.Capabilities)
	if err != nil {
		return "", err
	}
	return runtime.engine.Templates().Prepare(ctx, microvm.CreateRequest{
		ID:              uuid.NewString(),
		Pod:             microvm.PodSpec{Containers: []microvm.ContainerSpec{{Name: templateContainerName, Image: image}}},
		ImagePullPolicy: microvm.PullNever,
		InitialState:    microvm.InitialStateRunning,
		CPUQuota:        int64(template.CpuQuota),
		MemoryQuota:     int64(template.MemoryQuota),
		StorageQuota:    int64(template.StorageQuota),
		Capabilities:    capabilities,
		UseTemplate:     true,
	})
}

func (runtime *Runtime) RetainTemplates(keys []string) {
	runtime.engine.Templates().Retain(keys)
}

func (runtime *Runtime) SetWantedImages(images []string) {
	runtime.engine.Images().SetWanted(images)
}

func (runtime *Runtime) KeepImage(image string) {
	runtime.engine.Images().Keep(image)
}

func (runtime *Runtime) RemoveImage(ctx context.Context, image string) error {
	return runtime.engine.Images().Remove(ctx, image)
}

func (runtime *Runtime) ImageInfo(ctx context.Context, image string) (ImageInfo, error) {
	info, err := runtime.engine.Images().Get(ctx, image)
	if err != nil {
		return ImageInfo{}, err
	}
	return fromMicroVMImageInfo(info), nil
}

func (runtime *Runtime) InspectImageInRegistry(ctx context.Context, image string, registry *apiclient.Registry) (ImageDigest, error) {
	info, err := runtime.engine.Images().Inspect(ctx, image, toMicroVMRegistry(ctx, registry), "")
	if err != nil {
		return ImageDigest{}, err
	}
	return ImageDigest{Digest: info.Digest, SizeBytes: info.SizeBytes}, nil
}

func (runtime *Runtime) CreateSnapshot(
	ctx context.Context,
	assignment Assignment,
	imageReference string,
	registry *apiclient.Registry,
) (ImageInfo, error) {
	exact, err := registryImageReference(imageReference, registry)
	if err != nil {
		return ImageInfo{}, err
	}
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return ImageInfo{}, err
	}
	info, err := runtime.engine.Instances().ExportImage(ctx, assignment.WorkloadID, microvm.ExportImageRequest{
		Reference: exact,
		Registry:  toMicroVMRegistry(ctx, registry),
	})
	if err != nil {
		return ImageInfo{}, err
	}
	return fromMicroVMImageInfo(info), nil
}

func fromMicroVMImageInfo(info microvm.ImageInfo) ImageInfo {
	return ImageInfo{
		Reference: info.Reference, SizeBytes: info.SizeBytes, Digest: info.Digest,
	}
}

func registryImageReference(value string, registry *apiclient.Registry) (string, error) {
	baseRepository, err := snapshotRepository(registry)
	if err != nil {
		return "", err
	}
	named, err := reference.ParseNormalizedNamed(strings.TrimSpace(value))
	if err != nil {
		return "", fmt.Errorf("parse image reference: %w", err)
	}
	if _, tagged := named.(reference.Tagged); !tagged {
		return "", errors.New("image reference must use a tag")
	}
	if _, digested := named.(reference.Digested); digested {
		return "", errors.New("image reference must not combine a tag and digest")
	}
	if !strings.HasPrefix(named.Name(), baseRepository+"/") {
		return "", fmt.Errorf("image reference must be beneath %s", baseRepository)
	}
	return named.String(), nil
}

func snapshotRepository(registry *apiclient.Registry) (string, error) {
	if registry == nil {
		return "", errors.New("registry is required for a workload snapshot")
	}
	endpoint, err := url.Parse(strings.TrimSpace(registry.Url))
	if err != nil {
		return "", fmt.Errorf("parse snapshot registry URL: %w", err)
	}
	if endpoint.Host == "" {
		return "", errors.New("snapshot registry URL must include a host")
	}
	if endpoint.User != nil {
		return "", errors.New("snapshot registry URL must not include credentials")
	}
	if !slices.Contains(snapshotRegistrySchemes(), endpoint.Scheme) {
		return "", errors.New("snapshot registry URL must use http or https")
	}
	if strings.Trim(endpoint.Path, "/") != "" || endpoint.RawQuery != "" || endpoint.Fragment != "" {
		return "", errors.New("snapshot registry URL must contain only a scheme and host")
	}
	project := snapshotDefaultProject
	if configured := strings.TrimSpace(workload.Optional(registry.Project)); configured != "" {
		project = strings.Trim(configured, "/")
	}
	if project == "" || strings.Contains(project, "//") {
		return "", errors.New("snapshot registry project is invalid")
	}
	return endpoint.Host + "/" + project, nil
}

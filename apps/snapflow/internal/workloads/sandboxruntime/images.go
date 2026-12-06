// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"

	"github.com/distribution/reference"
	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type ImageInfo struct {
	Reference  string
	SizeBytes  int64
	Entrypoint []string
	Command    []string
	Digest     string
}

type ImageDigest struct {
	Digest    string
	SizeBytes int64
}

func snapshotRegistrySchemes() []string {
	return []string{"http", "https"}
}

func (runtime *Runtime) BuildImage(ctx context.Context, request *apiclient.BuildSnapshotPayload) (string, error) {
	image := request.Snapshot
	if request.PushToInternalRegistry {
		repository, err := snapshotRepository(request.Registry)
		if err != nil {
			return "", fmt.Errorf("resolve build destination: %w", err)
		}
		image = repository + "/" + strings.TrimPrefix(request.Snapshot, "/")
	}
	if err := runtime.engine.Images().Build(ctx, microvm.BuildRequest{
		Image:                  image,
		LogReference:           request.Snapshot,
		BuildLogUploadURL:      request.BuildLogUploadUrl,
		Registry:               toMicroVMRegistry(ctx, request.Registry),
		SourceRegistries:       toMicroVMRegistries(ctx, request.SourceRegistries),
		Dockerfile:             request.Dockerfile,
		Contexts:               toMicroVMBuildContexts(request.Contexts),
		PushToInternalRegistry: request.PushToInternalRegistry,
		CacheRegistry:          toMicroVMRegistry(ctx, &request.CacheRegistry),
		Tenant:                 request.OwnerId,
	}); err != nil {
		return "", err
	}
	return image, nil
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
	if err := runtime.engine.Images().Remove(ctx, source); err != nil {
		return fmt.Errorf("remove snapshot source %s: %w", source, err)
	}
	return nil
}

func (runtime *Runtime) PrepareTemplate(ctx context.Context, image string, template *apiclient.TemplatePreparation) (string, error) {
	if template == nil {
		return "", errors.New("template preparation specification is required")
	}
	if !runtime.preflight.TemplateAvailable {
		return "", nil
	}
	capabilities, err := toMicroVMCapabilities(template.Capabilities)
	if err != nil {
		return "", err
	}
	return runtime.engine.Templates().Prepare(ctx, microvm.CreateRequest{
		ID:              uuid.NewString(),
		Image:           image,
		ImagePullPolicy: microvm.PullNever,
		InitialState:    microvm.InitialStateRunning,
		CPUQuota:        int64(template.CpuQuota),
		MemoryQuota:     int64(template.MemoryQuota),
		StorageQuota:    int64(template.StorageQuota),
		ManagedWorkload: true,
		Capabilities:    capabilities,
	})
}

func (runtime *Runtime) RetainTemplates(keys []string) {
	runtime.engine.Templates().Retain(keys)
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
	info, err := runtime.engine.Instances().ExportImage(ctx, assignment.SandboxID, microvm.ExportImageRequest{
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
		Reference: info.Reference, SizeBytes: info.SizeBytes,
		Entrypoint: append([]string{}, info.Entrypoint...), Command: append([]string{}, info.Command...),
		Digest: info.Digest,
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
		return "", errors.New("registry is required for sandbox snapshot")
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

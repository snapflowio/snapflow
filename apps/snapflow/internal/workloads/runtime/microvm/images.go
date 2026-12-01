// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package microvm

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"

	distributionreference "github.com/distribution/reference"
	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/types"
	sandboxruntime "github.com/snapflowio/snapflow/internal/workloads/runtime"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
)

func snapshotRegistrySchemes() []string {
	return []string{"http", "https"}
}

func (runtime *Runtime) BuildImage(ctx context.Context, request *machinev1alpha1.BuildSnapshotPayload) (string, error) {
	image := request.GetSnapshot()
	if request.GetPushToInternalRegistry() {
		repository, err := snapshotRepository(request.GetRegistry())
		if err != nil {
			return "", fmt.Errorf("resolve build destination: %w", err)
		}
		image = repository + "/" + strings.TrimPrefix(request.GetSnapshot(), "/")
	}
	if err := runtime.engine.BuildImage(ctx, types.BuildRequest{
		Image:                  image,
		LogReference:           request.GetSnapshot(),
		BuildLogUploadURL:      request.GetBuildLogUploadUrl(),
		Registry:               toMicroVMRegistry(ctx, request.GetRegistry()),
		SourceRegistries:       toMicroVMRegistries(ctx, request.GetSourceRegistries()),
		Dockerfile:             request.GetDockerfile(),
		Contexts:               toMicroVMBuildContexts(request.GetContexts()),
		PushToInternalRegistry: request.GetPushToInternalRegistry(),
		CacheRegistry:          toMicroVMRegistry(ctx, request.GetCacheRegistry()),
		Tenant:                 request.GetOwnerId(),
	}); err != nil {
		return "", err
	}
	return image, nil
}

func toMicroVMBuildContexts(contexts []*machinev1alpha1.BuildContext) []types.BuildContextArchive {
	result := make([]types.BuildContextArchive, len(contexts))
	for index, buildContext := range contexts {
		result[index] = types.BuildContextArchive{
			Hash: buildContext.GetHash(), DownloadURL: buildContext.GetDownloadUrl(),
		}
	}
	return result
}

func (runtime *Runtime) PullImage(ctx context.Context, image string, registry *machinev1alpha1.Registry) error {
	return runtime.engine.PullImage(ctx, image, runtime.pullRegistry(ctx, image, registry), "")
}

func (runtime *Runtime) pullRegistry(ctx context.Context, image string, registry *machinev1alpha1.Registry) *types.Registry {
	if registry != nil {
		return toMicroVMRegistry(ctx, registry)
	}
	named, err := distributionreference.ParseNormalizedNamed(image)
	if err != nil || !strings.EqualFold(distributionreference.Domain(named), runtime.guestRegistryHost) {
		return nil
	}
	return runtime.guestRegistry
}

func (runtime *Runtime) PublishImage(ctx context.Context, request *machinev1alpha1.PublishSnapshotPayload) error {
	source, destination := request.GetSourceRef(), request.GetDestinationRef()
	if err := runtime.engine.PullImage(ctx, source, toMicroVMRegistry(ctx, request.GetSourceRegistry()), ""); err != nil {
		return fmt.Errorf("pull snapshot source %s: %w", source, err)
	}
	if err := runtime.engine.TagImage(ctx, source, destination); err != nil {
		return fmt.Errorf("tag snapshot source as %s: %w", destination, err)
	}
	if err := runtime.engine.PushImage(ctx, destination, toMicroVMRegistry(ctx, request.GetDestinationRegistry())); err != nil {
		return fmt.Errorf("push snapshot %s: %w", destination, err)
	}
	if err := runtime.engine.RemoveImage(ctx, source); err != nil {
		return fmt.Errorf("remove snapshot source %s: %w", source, err)
	}
	return nil
}

func (runtime *Runtime) PrepareTemplate(ctx context.Context, image string, template *machinev1alpha1.TemplatePreparation) (string, error) {
	if template == nil {
		return "", errors.New("template preparation specification is required")
	}
	if !runtime.preflight.FirecrackerTemplateAvailable {
		return "", nil
	}
	capabilities, err := toMicroVMCapabilities(template.GetCapabilities())
	if err != nil {
		return "", err
	}
	return runtime.engine.PrepareTemplate(ctx, types.CreateRequest{
		ID:              uuid.NewString(),
		Image:           image,
		ImagePullPolicy: types.ImagePullNever,
		InitialState:    types.InitialStateRunning,
		Hypervisor:      string(hypervisor.HypervisorFirecracker),
		CPUQuota:        int64(template.GetCpuQuota()),
		MemoryQuota:     int64(template.GetMemoryQuota()),
		StorageQuota:    int64(template.GetStorageQuota()),
		ManagedWorkload: true,
		Labels: map[string]string{
			profileLabel: string(hypervisor.InstanceProfileEphemeral),
		},
		Capabilities: capabilities,
	})
}

func (runtime *Runtime) RetainTemplates(keys []string) {
	runtime.engine.RetainTemplates(keys)
}

func (runtime *Runtime) RemoveImage(ctx context.Context, image string) error {
	return runtime.engine.RemoveImage(ctx, image)
}

func (runtime *Runtime) ImageInfo(ctx context.Context, image string) (sandboxruntime.ImageInfo, error) {
	info, err := runtime.engine.ImageInfo(ctx, image)
	if err != nil {
		return sandboxruntime.ImageInfo{}, err
	}
	return fromMicroVMImageInfo(info), nil
}

func (runtime *Runtime) InspectImageInRegistry(ctx context.Context, image string, registry *machinev1alpha1.Registry) (sandboxruntime.ImageDigest, error) {
	info, err := runtime.engine.InspectImage(ctx, image, toMicroVMRegistry(ctx, registry), "")
	if err != nil {
		return sandboxruntime.ImageDigest{}, err
	}
	return sandboxruntime.ImageDigest{Digest: info.Digest, SizeBytes: info.SizeBytes}, nil
}

func (runtime *Runtime) CreateSnapshot(
	ctx context.Context,
	assignment sandboxruntime.Assignment,
	reference string,
	registry *machinev1alpha1.Registry,
) (sandboxruntime.ImageInfo, error) {
	exact, err := registryImageReference(reference, registry)
	if err != nil {
		return sandboxruntime.ImageInfo{}, err
	}
	if err := runtime.Adopt(ctx, assignment); err != nil {
		return sandboxruntime.ImageInfo{}, err
	}
	info, err := runtime.engine.ExportInstanceImage(ctx, assignment.SandboxID, types.ExportImageRequest{
		Reference: exact,
		Registry:  toMicroVMRegistry(ctx, registry),
	})
	if err != nil {
		return sandboxruntime.ImageInfo{}, err
	}
	return fromMicroVMImageInfo(info), nil
}

func fromMicroVMImageInfo(info types.ImageInfo) sandboxruntime.ImageInfo {
	return sandboxruntime.ImageInfo{
		Reference: info.Reference, SizeBytes: info.SizeBytes,
		Entrypoint: slices.Clone(info.Entrypoint), Command: slices.Clone(info.Command),
		Digest: info.Digest,
	}
}

func registryImageReference(value string, registry *machinev1alpha1.Registry) (string, error) {
	baseRepository, err := snapshotRepository(registry)
	if err != nil {
		return "", err
	}
	named, err := distributionreference.ParseNormalizedNamed(strings.TrimSpace(value))
	if err != nil {
		return "", fmt.Errorf("parse image reference: %w", err)
	}
	if _, tagged := named.(distributionreference.Tagged); !tagged {
		return "", errors.New("image reference must use a tag")
	}
	if _, digested := named.(distributionreference.Digested); digested {
		return "", errors.New("image reference must not combine a tag and digest")
	}
	if !strings.HasPrefix(named.Name(), baseRepository+"/") {
		return "", fmt.Errorf("image reference must be beneath %s", baseRepository)
	}
	return named.String(), nil
}

func snapshotRepository(registry *machinev1alpha1.Registry) (string, error) {
	if registry == nil {
		return "", errors.New("registry is required for sandbox snapshot")
	}
	endpoint, err := url.Parse(strings.TrimSpace(registry.GetUrl()))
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
	if configured := strings.TrimSpace(registry.GetProject()); configured != "" {
		project = strings.Trim(configured, "/")
	}
	if project == "" || strings.Contains(project, "//") {
		return "", errors.New("snapshot registry project is invalid")
	}
	return endpoint.Host + "/" + project, nil
}

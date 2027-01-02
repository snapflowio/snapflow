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

package ociregistry

import (
	"context"
	"fmt"
	"maps"
	"strings"

	"github.com/docker/go-units"
	"github.com/google/go-containerregistry/pkg/authn"
	"github.com/google/go-containerregistry/pkg/name"
	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/remote"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

const (
	maximumConfigBytes = 8 * units.MiB
	maximumLayerBytes  = units.PiB
)

type registryAuthentication uint8

const (
	registryAuthenticationDefault registryAuthentication = iota
	RegistryAuthenticationAnonymous
)

type Metadata struct {
	Reference  string
	Repository string
	Digest     string
	Platform   imageref.Platform
	Entrypoint []string
	Cmd        []string
	User       string
	Env        map[string]string
	Labels     map[string]string
	WorkingDir string
	StopSignal string
	SizeBytes  int64
}

func Inspect(ctx context.Context, guard *RegistryGuard, imageRef string, registry *microvm.Registry, requestedPlatform string) (Metadata, error) {
	normalized, err := imageref.ParseReference(imageRef)
	if err != nil {
		return Metadata{}, err
	}

	platform, err := imageref.ResolvePlatform(requestedPlatform)
	if err != nil {
		return Metadata{}, err
	}

	ref, err := ParseRegistryReference(normalized.String(), registry)
	if err != nil {
		return Metadata{}, fmt.Errorf("%w: parse image reference: %w", imageref.ErrInvalidReference, err)
	}

	image, err := fetchImage(ctx, guard, ref, registry, platform)
	if err != nil {
		return Metadata{}, err
	}

	metadata, err := MetadataFromImage(normalized.String(), normalized.Repository(), image)
	if err != nil {
		return Metadata{}, err
	}
	if !platform.Matches(metadata.Platform) {
		return Metadata{}, fmt.Errorf("%w: requested %s but manifest is %s", imageref.ErrInvalidPlatform, platform, metadata.Platform)
	}
	return metadata, nil
}

func fetchImage(ctx context.Context, guard *RegistryGuard, ref name.Reference, registry *microvm.Registry, platform imageref.Platform) (v1.Image, error) {
	image, err := remote.Image(ref, RemoteOptions(ctx, guard, registry, platform, registryAuthenticationDefault)...)
	if err != nil {
		return nil, classifyManifestError(ref, platform, err)
	}
	return image, nil
}

func FetchResolved(ctx context.Context, guard *RegistryGuard, metadata Metadata, registry *microvm.Registry) (v1.Image, error) {
	ref, err := ParseRegistryReference(metadata.Repository+imageref.DigestSeparator+metadata.Digest, registry)
	if err != nil {
		return nil, fmt.Errorf("%w: parse resolved image reference: %w", imageref.ErrInvalidReference, err)
	}
	return fetchImage(ctx, guard, ref, registry, metadata.Platform)
}

func validateManifest(reference string, manifest *v1.Manifest) error {
	if size := manifest.Config.Size; size < 0 || size > maximumConfigBytes {
		return fmt.Errorf("%w: the configuration of %s is declared with %d bytes, the limit is %d", imageref.ErrInvalidReference, reference, size, maximumConfigBytes)
	}
	var total int64
	for _, layer := range manifest.Layers {
		if layer.Size < 0 || layer.Size > maximumLayerBytes-total {
			return fmt.Errorf("%w: the layers of %s are declared with an impossible size", imageref.ErrInvalidReference, reference)
		}
		total += layer.Size
	}
	return nil
}

func MetadataFromImage(reference, repository string, image v1.Image) (Metadata, error) {
	manifest, err := image.Manifest()
	if err != nil {
		return Metadata{}, fmt.Errorf("read image manifest for %s: %w", reference, err)
	}
	if err := validateManifest(reference, manifest); err != nil {
		return Metadata{}, err
	}
	config, err := image.ConfigFile()
	if err != nil {
		return Metadata{}, fmt.Errorf("read image config for %s: %w", reference, err)
	}
	digest, err := image.Digest()
	if err != nil {
		return Metadata{}, fmt.Errorf("read image digest for %s: %w", reference, err)
	}
	platform := imageref.Platform{
		OS:           config.OS,
		Architecture: config.Architecture,
		Variant:      config.Variant,
	}.Normalize()
	if err := platform.Validate(); err != nil {
		return Metadata{}, fmt.Errorf("image platform: %w", err)
	}
	return Metadata{
		Reference:  reference,
		Repository: repository,
		Digest:     digest.String(),
		Platform:   platform,
		Entrypoint: append([]string(nil), config.Config.Entrypoint...),
		Cmd:        append([]string(nil), config.Config.Cmd...),
		User:       config.Config.User,
		Env:        envSliceToMap(config.Config.Env),
		Labels:     maps.Clone(config.Config.Labels),
		WorkingDir: config.Config.WorkingDir,
		StopSignal: imageref.NormalizeStopSignal(config.Config.StopSignal),
		SizeBytes:  imageSizeBytes(manifest),
	}, nil
}

func RemoteOptions(ctx context.Context, guard *RegistryGuard, registry *microvm.Registry, platform imageref.Platform, authentication registryAuthentication) []remote.Option {
	options := []remote.Option{
		remote.WithContext(ctx),
		remote.WithTransport(guard.Transport()),
		remote.WithPlatform(v1.Platform{
			OS:           platform.OS,
			Architecture: platform.Architecture,
			Variant:      platform.Variant,
		}),
	}

	if authentication == RegistryAuthenticationAnonymous {
		return append(options, remote.WithAuth(authn.Anonymous))
	}
	return append(options, RegistryAuth(registry))
}

func RegistryAuth(registry *microvm.Registry) remote.Option {
	return remote.WithAuth(registryAuthenticator(registry))
}

func registryAuthenticator(registry *microvm.Registry) authn.Authenticator {
	switch {
	case registry == nil:
		return authn.Anonymous
	case registry.Authenticator != nil:
		return registry.Authenticator
	case registry.Username != "" || registry.Password != "":
		return authn.FromConfig(authn.AuthConfig{
			Username: registry.Username,
			Password: registry.Password,
		})
	default:
		return authn.Anonymous
	}
}

func envSliceToMap(values []string) map[string]string {
	if len(values) == 0 {
		return nil
	}

	env := make(map[string]string, len(values))
	for _, entry := range values {
		if key, value, found := strings.Cut(entry, "="); found {
			env[key] = value
		}
	}
	return env
}

func imageSizeBytes(manifest *v1.Manifest) int64 {
	if manifest == nil {
		return 0
	}
	total := manifest.Config.Size
	for _, layer := range manifest.Layers {
		total += layer.Size
	}
	return total
}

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

package images

import (
	"context"
	"fmt"
	"maps"
	"strings"

	"github.com/google/go-containerregistry/pkg/authn"
	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/remote"
	"github.com/snapflowio/microvm-go"
)

type registryAuthentication uint8

const (
	registryAuthenticationDefault registryAuthentication = iota
	registryAuthenticationAnonymous
)

type Metadata struct {
	Reference  string
	Repository string
	Digest     string
	Platform   Platform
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
	metadata, image, err := Fetch(ctx, guard, imageRef, registry, requestedPlatform)
	if err != nil {
		return Metadata{}, err
	}
	if image == nil {
		return Metadata{}, fmt.Errorf("fetched image has no image payload")
	}
	return metadata, nil
}

func Fetch(ctx context.Context, guard *RegistryGuard, imageRef string, registry *microvm.Registry, requestedPlatform string) (Metadata, v1.Image, error) {
	normalized, err := ParseReference(imageRef)
	if err != nil {
		return Metadata{}, nil, err
	}

	platform, err := ResolvePlatform(requestedPlatform)
	if err != nil {
		return Metadata{}, nil, err
	}

	ref, err := parseRegistryReference(normalized.String(), registry)
	if err != nil {
		return Metadata{}, nil, fmt.Errorf("%w: parse image reference: %w", ErrInvalidReference, err)
	}

	image, err := remote.Image(ref, remoteOptions(ctx, guard, registry, platform, registryAuthenticationDefault)...)
	if err != nil {
		return Metadata{}, nil, classifyRegistryError(
			fmt.Errorf("fetch image manifest for %s on %s: %w", normalized.String(), platform, err),
		)
	}

	metadata, err := metadataFromImage(normalized.String(), normalized.Repository(), image)
	if err != nil {
		return Metadata{}, nil, err
	}
	if !platform.Matches(metadata.Platform) {
		return Metadata{}, nil, fmt.Errorf("%w: requested %s but manifest is %s", ErrInvalidPlatform, platform, metadata.Platform)
	}
	return metadata, image, nil
}

func metadataFromImage(reference, repository string, image v1.Image) (Metadata, error) {
	config, err := image.ConfigFile()
	if err != nil {
		return Metadata{}, fmt.Errorf("read image config for %s: %w", reference, err)
	}
	digest, err := image.Digest()
	if err != nil {
		return Metadata{}, fmt.Errorf("read image digest for %s: %w", reference, err)
	}
	manifest, err := image.Manifest()
	if err != nil {
		return Metadata{}, fmt.Errorf("read image manifest for %s: %w", reference, err)
	}
	platform := Platform{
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
		StopSignal: normalizeStopSignal(config.Config.StopSignal),
		SizeBytes:  imageSizeBytes(manifest),
	}, nil
}

func remoteOptions(ctx context.Context, guard *RegistryGuard, registry *microvm.Registry, platform Platform, authentication registryAuthentication) []remote.Option {
	options := []remote.Option{
		remote.WithContext(ctx),
		remote.WithTransport(guard.transport()),
		remote.WithPlatform(v1.Platform{
			OS:           platform.OS,
			Architecture: platform.Architecture,
			Variant:      platform.Variant,
		}),
	}

	if authentication == registryAuthenticationAnonymous {
		return append(options, remote.WithAuth(authn.Anonymous))
	}
	return append(options, registryAuth(registry))
}

func registryAuth(registry *microvm.Registry) remote.Option {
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

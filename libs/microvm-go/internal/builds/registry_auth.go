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
	"net/url"
	"slices"
	"strings"

	"github.com/docker/cli/cli/config"
	clitypes "github.com/docker/cli/cli/config/types"
	"github.com/moby/buildkit/session"
	"github.com/moby/buildkit/session/auth/authprovider"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/images"
)

const (
	registryPathSeparator  = '/'
	registryScopeSeparator = ":"
	repositoryScopeType    = "repository"
	registryScopeParts     = 3
	otherNamespaceRank     = -1
	unselectedRank         = otherNamespaceRank - 1
)

type registryLogin struct {
	namespace []string
	auth      clitypes.AuthConfig
}

type registryCredentials map[string][]registryLogin

func keepRegistryTokensIn(paths datadir.Layout) {
	config.SetDir(paths.SystemRegistryAuthDir())
}

func newRegistryCredentials(sourceRegistries []microvm.Registry, mirror mirrorRegistry) (registryCredentials, error) {
	credentials := make(registryCredentials, len(sourceRegistries)+1)
	for _, current := range sourceRegistries {
		if current.Username == "" && current.Password == "" {
			continue
		}
		host, err := registryHost(current.URL)
		if err != nil {
			return nil, err
		}
		key, err := images.CanonicalRegistryHost(host)
		if err != nil {
			return nil, fmt.Errorf("canonicalize builder registry host %s: %w", host, err)
		}
		login := registryLogin{auth: clitypes.AuthConfig{Username: current.Username, Password: current.Password, ServerAddress: host}}
		if current.Project != nil {
			login.namespace = repositoryPath(*current.Project)
		}
		credentials[key] = append(credentials[key], login)
	}
	mirrorKey, err := images.CanonicalRegistryHost(mirror.host)
	if err != nil {
		return nil, fmt.Errorf("canonicalize image mirror registry host %s: %w", mirror.host, err)
	}
	if _, exists := credentials[mirrorKey]; !exists {
		credentials[mirrorKey] = []registryLogin{{auth: clitypes.AuthConfig{Username: mirror.username, Password: mirror.password, ServerAddress: mirror.host}}}
	}
	return credentials, nil
}

func (credentials registryCredentials) lookup(
	ctx context.Context,
	host string,
	scope []string,
	cacheCheck authprovider.ExpireCachedAuthCheck,
) (clitypes.AuthConfig, error) {
	key, err := images.CanonicalRegistryHost(host)
	if err != nil {
		return clitypes.AuthConfig{}, fmt.Errorf("canonicalize registry host %s: %w", host, err)
	}
	return selectRegistryLogin(credentials[key], scopedRepository(scope)), nil
}

func selectRegistryLogin(newestFirst []registryLogin, repository []string) clitypes.AuthConfig {
	var selected clitypes.AuthConfig
	best := unselectedRank
	for _, login := range newestFirst {
		if rank := namespaceRank(login.namespace, repository); rank > best {
			selected, best = login.auth, rank
		}
	}
	return selected
}

func namespaceRank(namespace, repository []string) int {
	if len(namespace) > len(repository) || !slices.Equal(namespace, repository[:len(namespace)]) {
		return otherNamespaceRank
	}
	return len(namespace)
}

func scopedRepository(scopes []string) []string {
	for _, scope := range scopes {
		for value := range strings.FieldsSeq(scope) {
			parts := strings.SplitN(value, registryScopeSeparator, registryScopeParts)
			if len(parts) == registryScopeParts && parts[0] == repositoryScopeType {
				return repositoryPath(parts[1])
			}
		}
	}
	return nil
}

func repositoryPath(value string) []string {
	return strings.FieldsFunc(strings.ToLower(value), func(char rune) bool {
		return char == registryPathSeparator
	})
}

func (credentials registryCredentials) attachable() session.Attachable {
	return authprovider.NewDockerAuthProvider(authprovider.DockerAuthProviderConfig{AuthConfigProvider: credentials.lookup})
}

func registryHost(value string) (string, error) {
	endpoint, err := url.Parse(strings.TrimSpace(value))
	if err != nil {
		return "", fmt.Errorf("parse builder registry URL: %w", err)
	}
	if endpoint.Host == "" || (endpoint.Scheme != "http" && endpoint.Scheme != "https") {
		return "", errors.New("builder registry URL must use HTTP or HTTPS and include a host")
	}
	if endpoint.User != nil || strings.Trim(endpoint.Path, "/") != "" || endpoint.RawQuery != "" || endpoint.Fragment != "" {
		return "", errors.New("builder registry URL must contain only a scheme and host")
	}
	return endpoint.Host, nil
}

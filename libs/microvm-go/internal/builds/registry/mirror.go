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

package registry

import (
	"errors"
	"fmt"
	"net"
	"net/netip"
	"net/url"
	"strings"

	"github.com/pelletier/go-toml/v2"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/builds/builder"
)

const (
	ociWorker            = "oci"
	dockerHubRegistry    = "docker.io"
	dockerHubMirrorPath  = "/mirror/docker.io"
	loopbackHostname     = "localhost"
	insecureRegistryHTTP = "http"
)

type mirrorRegistry struct {
	host     string
	insecure bool
	username string
	password string
}

type buildkitRegistryConfig struct {
	Mirrors []string `toml:"mirrors,omitempty"`
	HTTP    bool     `toml:"http,omitempty"`
}

type buildkitWorkerConfig struct {
	GC           bool   `toml:"gc"`
	MaxUsedSpace string `toml:"maxUsedSpace"`
}

type buildkitConfig struct {
	Worker   map[string]buildkitWorkerConfig   `toml:"worker"`
	Registry map[string]buildkitRegistryConfig `toml:"registry"`
}

func ResolveMirror(registry *microvm.Registry, machineGateway string) (mirrorRegistry, error) {
	if registry == nil {
		return mirrorRegistry{}, errors.New("image mirror registry is required")
	}
	if registry.Username == "" || registry.Password == "" {
		return mirrorRegistry{}, errors.New("image mirror registry credential is required")
	}
	host, err := registryHost(registry.URL)
	if err != nil {
		return mirrorRegistry{}, err
	}
	endpoint, err := url.Parse(strings.TrimSpace(registry.URL))
	if err != nil {
		return mirrorRegistry{}, fmt.Errorf("parse image mirror registry URL: %w", err)
	}
	guestHost, err := guestReachableHost(host, machineGateway)
	if err != nil {
		return mirrorRegistry{}, err
	}
	return mirrorRegistry{
		host:     guestHost,
		insecure: endpoint.Scheme == insecureRegistryHTTP,
		username: registry.Username,
		password: registry.Password,
	}, nil
}

func guestReachableHost(host, machineGateway string) (string, error) {
	hostname, port, err := net.SplitHostPort(host)
	if err != nil {
		hostname, port = host, ""
	}
	if !isLoopbackHost(hostname) {
		return host, nil
	}
	if strings.TrimSpace(machineGateway) == "" {
		return "", fmt.Errorf("image mirror registry %s is on the machine loopback but no guest gateway is configured", host)
	}
	if port == "" {
		return machineGateway, nil
	}
	return net.JoinHostPort(machineGateway, port), nil
}

func isLoopbackHost(hostname string) bool {
	if strings.EqualFold(hostname, loopbackHostname) {
		return true
	}
	address, err := netip.ParseAddr(hostname)
	return err == nil && address.IsLoopback()
}

func (registry mirrorRegistry) DaemonConfig() ([]byte, error) {
	config := buildkitConfig{
		Worker: map[string]buildkitWorkerConfig{
			ociWorker: {GC: true, MaxUsedSpace: builder.MaxUsedSpace},
		},
		Registry: map[string]buildkitRegistryConfig{
			dockerHubRegistry: {Mirrors: []string{registry.host + dockerHubMirrorPath}},
		},
	}
	if registry.insecure {
		config.Registry[registry.host] = buildkitRegistryConfig{HTTP: true}
	}
	data, err := toml.Marshal(config)
	if err != nil {
		return nil, fmt.Errorf("encode BuildKit configuration: %w", err)
	}
	return data, nil
}

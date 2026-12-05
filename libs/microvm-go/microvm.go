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

package microvm

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/builds"
	"github.com/snapflowio/microvm-go/devices"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/host"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/datadir"
	microvmruntime "github.com/snapflowio/microvm-go/internal/runtime"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/microvm-go/network"
	"github.com/snapflowio/microvm-go/types"
)

type (
	Runtime            = microvmruntime.Backend
	PreparedBootAssets = microvmruntime.PreparedBootAssets
	Capacity           = admission.Resources
)

type HostAssets struct {
	CloudHypervisorPath    string
	CloudHypervisorVersion string
	KernelPath             string
	InitrdPath             string
}

type Config struct {
	DataDir                string
	HostAssets             HostAssets
	SerialConsole          bool
	HostServicePorts       []uint16
	TemplateCacheEntries   int
	TemplateCacheBytes     int64
	TemplateMaxUnusedAge   time.Duration
	TemplateBuildLimit     int
	TemplatePoolSize       int
	NetworkPoolSize        int
	TrustedTransferOrigins []string
	GuestBundles           []guest.Bundle
	GuestBundleRegistryURL string
	TrustedRegistryHosts   []string
	PinnedImages           []string
	BuilderImage           string
	BuilderWorkspaceGiB    int64
	HostGPU                host.HostGPUInfo
	Offered                Offer
}

type Dependencies struct {
	BuildLogPath func(string) (string, error)
}

func New(ctx context.Context, config Config, dependencies Dependencies) (*Runtime, error) {
	runtimeConfig, err := runtimeConfiguration(config, dependencies)
	if err != nil {
		return nil, err
	}
	return microvmruntime.NewBackend(ctx, runtimeConfig)
}

func runtimeConfiguration(config Config, dependencies Dependencies) (microvmruntime.Config, error) {
	dataDir := strings.TrimSpace(config.DataDir)
	if dataDir == "" || !filepath.IsAbs(dataDir) {
		return microvmruntime.Config{}, errors.New("microvm data directory must be an absolute path")
	}
	if config.NetworkPoolSize < 0 || config.NetworkPoolSize >= network.SlotCapacity() {
		return microvmruntime.Config{}, fmt.Errorf("the sandbox network pool size must be between 0 and %d", network.SlotCapacity()-1)
	}
	if config.BuilderWorkspaceGiB <= 0 {
		return microvmruntime.Config{}, errors.New("the builder workspace size must be positive")
	}
	if err := validateHostAssets(config.HostAssets); err != nil {
		return microvmruntime.Config{}, err
	}
	if err := guest.ValidateBundles(config.GuestBundles); err != nil {
		return microvmruntime.Config{}, err
	}
	registry, err := guestBundleRegistry(config.GuestBundleRegistryURL)
	if err != nil {
		return microvmruntime.Config{}, err
	}
	transfers, err := transfer.NewPolicy(config.TrustedTransferOrigins)
	if err != nil {
		return microvmruntime.Config{}, err
	}
	paths := datadir.New(filepath.Clean(dataDir))
	leased, err := leasedGPUs(paths)
	if err != nil {
		return microvmruntime.Config{}, err
	}
	hostGPU := host.IncludeLeasedGPUs(config.HostGPU, leased)
	passthroughGPUs, err := host.PassthroughGPUCount(hostGPU)
	if err != nil {
		return microvmruntime.Config{}, fmt.Errorf("detect machine GPU capacity: %w", err)
	}
	quarantine := devices.NewGPUQuarantine(paths.SystemGPUQuarantineDir())
	detect := func() (Capacity, error) { return admission.DetectCapacity(dataDir) }
	capacity := capacityProbe(detect, listableGPUs(int64(passthroughGPUs), quarantine), config.Offered)
	return microvmruntime.Config{
		Paths:         paths,
		GPUQuarantine: quarantine,
		HostGPU:       hostGPU,
		KernelPath:    filepath.Clean(config.HostAssets.KernelPath),
		InitrdPath:    filepath.Clean(config.HostAssets.InitrdPath),
		VMMBinary: cloudhypervisor.BinaryInfo{
			Path:    config.HostAssets.CloudHypervisorPath,
			Version: config.HostAssets.CloudHypervisorVersion,
		},
		Builds:               builds.Config{LogPath: dependencies.BuildLogPath, BuilderImage: config.BuilderImage, WorkspaceGiB: config.BuilderWorkspaceGiB},
		Transfers:            transfers,
		Capacity:             capacity,
		GuestBundles:         append([]guest.Bundle(nil), config.GuestBundles...),
		GuestBundleRegistry:  registry,
		TrustedRegistryHosts: append([]string(nil), config.TrustedRegistryHosts...),
		PinnedImages:         append([]string(nil), config.PinnedImages...),
		SerialConsole:        config.SerialConsole,
		HostServicePorts:     append([]uint16(nil), config.HostServicePorts...),
		TemplateCacheLimit:   config.TemplateCacheEntries,
		TemplateCacheBytes:   config.TemplateCacheBytes,
		TemplateMaxUnused:    config.TemplateMaxUnusedAge,
		TemplateBuildLimit:   config.TemplateBuildLimit,
		TemplatePoolSize:     config.TemplatePoolSize,
		NetworkPoolSize:      config.NetworkPoolSize,
	}, nil
}

func validateHostAssets(assets HostAssets) error {
	for _, candidate := range []struct {
		name  string
		value string
	}{
		{name: "kernel", value: assets.KernelPath},
		{name: "initrd", value: assets.InitrdPath},
	} {
		if !filepath.IsAbs(filepath.Clean(strings.TrimSpace(candidate.value))) {
			return fmt.Errorf("%s path must be absolute", candidate.name)
		}
	}
	return nil
}

func guestBundleRegistry(value string) (*types.Registry, error) {
	endpoint, err := url.Parse(strings.TrimSpace(value))
	if err != nil || endpoint.Host == "" {
		return nil, errors.New("guest bundle registry URL must be an absolute HTTP or HTTPS origin")
	}
	if endpoint.Scheme != "http" && endpoint.Scheme != "https" {
		return nil, errors.New("guest bundle registry URL must use HTTP or HTTPS")
	}
	if endpoint.User != nil || endpoint.Path != "" || endpoint.RawQuery != "" || endpoint.Fragment != "" {
		return nil, errors.New("guest bundle registry URL must not include credentials, path, query, or fragment")
	}
	return &types.Registry{URL: endpoint.String()}, nil
}

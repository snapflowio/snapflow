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

package engine

import (
	"errors"
	"fmt"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/instances"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/preflight"
)

type Config struct {
	DataDir   string
	Assets    Assets
	Guest     GuestConfig
	Templates TemplateConfig
	Network   NetworkConfig
	Builds    BuildConfig
	Images    ImageConfig
	Transfers TransferConfig
	GPUs      microvm.GPUInventory
	Offer     microvm.Offer
}

type Assets struct {
	CloudHypervisor        string
	CloudHypervisorVersion string
	Kernel                 string
	Initrd                 string
}

type GuestConfig struct {
	Platform            string
	Capabilities        []guest.SandboxCapability
	Bundles             []guest.Bundle
	RegistryURL         string
	SerialConsole       bool
	MachineServicePorts []uint16
}

type TemplateConfig struct {
	CacheEntries int
	CacheBytes   int64
	MaxUnusedAge time.Duration
	BuildLimit   int
	PoolSize     int
}

type NetworkConfig struct {
	PoolSize int
}

type BuildConfig struct {
	Image        string
	WorkspaceGiB int64
	LogPath      func(buildID string) (string, error)
}

type ImageConfig struct {
	TrustedRegistryHosts []string
	PinnedImages         []string
}

type TransferConfig struct {
	TrustedOrigins []string
}

func newLauncher(cfg Config, paths datadir.Layout, identities *jail.IdentityRegistry) (*vm.Launcher, error) {
	binary, err := cloudhypervisor.BinaryInfo{
		Path:    cfg.Assets.CloudHypervisor,
		Version: cfg.Assets.CloudHypervisorVersion,
	}.Normalized()
	if err != nil {
		return nil, fmt.Errorf("configure immutable machine assets: %w", err)
	}
	return vm.NewLauncher(vm.Config{
		Paths:                paths,
		KernelPath:           filepath.Clean(cfg.Assets.Kernel),
		InitrdPath:           filepath.Clean(cfg.Assets.Initrd),
		Binary:               binary,
		Identities:           identities,
		SerialConsole:        cfg.Guest.SerialConsole,
		TransparentHugePages: preflight.CheckTransparentHugePages() == nil,
	}), nil
}

type validatedConfig struct {
	dataDir   string
	registry  *microvm.Registry
	transfers transfer.Policy
}

func (c Config) Validate() error {
	_, err := c.validated()
	return err
}

func (c Config) validated() (validatedConfig, error) {
	dataDir := strings.TrimSpace(c.DataDir)
	if dataDir == "" || !filepath.IsAbs(dataDir) {
		return validatedConfig{}, errors.New("microvm data directory must be an absolute path")
	}
	if c.Network.PoolSize < 0 || c.Network.PoolSize >= network.SlotCapacity() {
		return validatedConfig{}, fmt.Errorf("the sandbox network pool size must be between 0 and %d", network.SlotCapacity()-1)
	}
	if c.Builds.WorkspaceGiB <= 0 {
		return validatedConfig{}, errors.New("the builder workspace size must be positive")
	}
	if err := validateAssets(c.Assets); err != nil {
		return validatedConfig{}, err
	}
	if err := guest.ValidateBundles(c.Guest.Bundles); err != nil {
		return validatedConfig{}, err
	}
	registry, err := guestBundleRegistry(c.Guest.RegistryURL)
	if err != nil {
		return validatedConfig{}, err
	}
	transfers, err := transfer.NewPolicy(c.Transfers.TrustedOrigins)
	if err != nil {
		return validatedConfig{}, err
	}
	return validatedConfig{dataDir: filepath.Clean(dataDir), registry: registry, transfers: transfers}, nil
}

func managerConfiguration(cfg Config) (instances.Config, error) {
	valid, err := cfg.validated()
	if err != nil {
		return instances.Config{}, err
	}
	dataDir := valid.dataDir
	paths := datadir.New(dataDir)
	leased, err := gpu.Leased(paths)
	if err != nil {
		return instances.Config{}, err
	}
	gpus := preflight.IncludeLeasedGPUs(cfg.GPUs, leased)
	passthroughGPUs, err := preflight.PassthroughGPUCount(gpus)
	if err != nil {
		return instances.Config{}, fmt.Errorf("detect machine GPU capacity: %w", err)
	}
	quarantine := gpu.NewQuarantine(paths.SystemGPUQuarantineDir())
	detect := func() (admission.Resources, error) { return admission.DetectCapacity(dataDir) }
	capacity := capacityProbe(detect, listableGPUs(int64(passthroughGPUs), quarantine), cfg.Offer)
	return instances.Config{
		Paths:                paths,
		GPUQuarantine:        quarantine,
		GPUs:                 gpus,
		Builds:               builds.Config{LogPath: cfg.Builds.LogPath, BuilderImage: cfg.Builds.Image, WorkspaceGiB: cfg.Builds.WorkspaceGiB},
		Transfers:            valid.transfers,
		Capacity:             capacity,
		GuestBundles:         append([]guest.Bundle(nil), cfg.Guest.Bundles...),
		GuestBundleRegistry:  valid.registry,
		TrustedRegistryHosts: append([]string(nil), cfg.Images.TrustedRegistryHosts...),
		PinnedImages:         append([]string(nil), cfg.Images.PinnedImages...),
		MachineServicePorts:  append([]uint16(nil), cfg.Guest.MachineServicePorts...),
		TemplateCacheLimit:   cfg.Templates.CacheEntries,
		TemplateCacheBytes:   cfg.Templates.CacheBytes,
		TemplateMaxUnused:    cfg.Templates.MaxUnusedAge,
		TemplateBuildLimit:   cfg.Templates.BuildLimit,
		TemplatePoolSize:     cfg.Templates.PoolSize,
		NetworkPoolSize:      cfg.Network.PoolSize,
	}, nil
}

func validateAssets(assets Assets) error {
	for _, candidate := range []struct {
		name  string
		value string
	}{
		{name: "kernel", value: assets.Kernel},
		{name: "initrd", value: assets.Initrd},
	} {
		if !filepath.IsAbs(filepath.Clean(strings.TrimSpace(candidate.value))) {
			return fmt.Errorf("%s path must be absolute", candidate.name)
		}
	}
	return nil
}

func guestBundleRegistry(value string) (*microvm.Registry, error) {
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
	return &microvm.Registry{URL: endpoint.String()}, nil
}

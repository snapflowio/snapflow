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
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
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

type Assets struct {
	CloudHypervisor        string
	CloudHypervisorVersion string
	Kernel                 string
	Initrd                 string
}

type Config struct {
	DataDir                string
	Assets                 Assets
	SerialConsole          bool
	MachineServicePorts    []uint16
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
	BuildLogPath           func(buildID string) (string, error)
	GPUs                   microvm.GPUInventory
	Offer                  microvm.Offer
}

const dataDirMode = 0o755

type Engine struct {
	*instances.Manager
	launcher *vm.Launcher
}

func Open(ctx context.Context, cfg Config) (*Engine, error) {
	managerConfig, err := managerConfiguration(cfg)
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(managerConfig.Paths.DataDir(), dataDirMode); err != nil {
		return nil, fmt.Errorf("create microvm data dir: %w", err)
	}
	identities, err := jail.OpenIdentityRegistry(managerConfig.Paths.SystemJailIdentitiesDir())
	if err != nil {
		return nil, err
	}
	launcher, err := newLauncher(cfg, managerConfig.Paths, identities)
	if err != nil {
		return nil, err
	}
	managerConfig.Launcher = launcher
	manager, err := instances.NewManager(ctx, managerConfig)
	if err != nil {
		return nil, err
	}
	return &Engine{Manager: manager, launcher: launcher}, nil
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
		SerialConsole:        cfg.SerialConsole,
		TransparentHugePages: preflight.CheckTransparentHugePages() == nil,
	}), nil
}

func managerConfiguration(cfg Config) (instances.Config, error) {
	dataDir := strings.TrimSpace(cfg.DataDir)
	if dataDir == "" || !filepath.IsAbs(dataDir) {
		return instances.Config{}, errors.New("microvm data directory must be an absolute path")
	}
	if cfg.NetworkPoolSize < 0 || cfg.NetworkPoolSize >= network.SlotCapacity() {
		return instances.Config{}, fmt.Errorf("the sandbox network pool size must be between 0 and %d", network.SlotCapacity()-1)
	}
	if cfg.BuilderWorkspaceGiB <= 0 {
		return instances.Config{}, errors.New("the builder workspace size must be positive")
	}
	if err := validateAssets(cfg.Assets); err != nil {
		return instances.Config{}, err
	}
	if err := guest.ValidateBundles(cfg.GuestBundles); err != nil {
		return instances.Config{}, err
	}
	registry, err := guestBundleRegistry(cfg.GuestBundleRegistryURL)
	if err != nil {
		return instances.Config{}, err
	}
	transfers, err := transfer.NewPolicy(cfg.TrustedTransferOrigins)
	if err != nil {
		return instances.Config{}, err
	}
	paths := datadir.New(filepath.Clean(dataDir))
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
		Builds:               builds.Config{LogPath: cfg.BuildLogPath, BuilderImage: cfg.BuilderImage, WorkspaceGiB: cfg.BuilderWorkspaceGiB},
		Transfers:            transfers,
		Capacity:             capacity,
		GuestBundles:         append([]guest.Bundle(nil), cfg.GuestBundles...),
		GuestBundleRegistry:  registry,
		TrustedRegistryHosts: append([]string(nil), cfg.TrustedRegistryHosts...),
		PinnedImages:         append([]string(nil), cfg.PinnedImages...),
		MachineServicePorts:  append([]uint16(nil), cfg.MachineServicePorts...),
		TemplateCacheLimit:   cfg.TemplateCacheEntries,
		TemplateCacheBytes:   cfg.TemplateCacheBytes,
		TemplateMaxUnused:    cfg.TemplateMaxUnusedAge,
		TemplateBuildLimit:   cfg.TemplateBuildLimit,
		TemplatePoolSize:     cfg.TemplatePoolSize,
		NetworkPoolSize:      cfg.NetworkPoolSize,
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

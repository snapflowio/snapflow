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
	"log/slog"
	"net/url"
	"path/filepath"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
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
	Disk      DiskConfig
	GPUs      []microvm.GPU
	Offer     microvm.Offer
}

const (
	DefaultDiskHighUsagePercent = 85
	DefaultDiskLowUsagePercent  = 80
	maximumDiskUsagePercent     = 100
)

type DiskConfig struct {
	HighUsagePercent int
	LowUsagePercent  int
}

type Assets struct {
	Isolation         microvm.Isolation
	Hypervisor        string
	HypervisorVersion string
	Kernel            string
	Initrd            string
}

type GuestConfig struct {
	Capabilities        []guest.Feature
	Bundles             []guest.Bundle
	RegistryURL         string
	SerialConsole       bool
	MachineServicePorts []uint16
	RestartSecrets      microvm.SecretEnvSource
}

type TemplateConfig struct {
	CacheEntries int
	CacheBytes   int64
	MaxUnusedAge time.Duration
	BuildLimit   int
}

type NetworkConfig struct {
	PoolSize int
}

type BuildConfig struct {
	Image        string
	WorkspaceGiB int64
}

type ImageConfig struct {
	TrustedRegistryHosts []string
	PinnedImages         []string
}

type TransferConfig struct {
	TrustedOrigins []string
}

func newLauncher(cfg Config, paths datadir.Layout, logger *slog.Logger) (*vm.Launcher, error) {
	backend, err := newBackend(cfg.Assets, paths, logger)
	if err != nil {
		return nil, fmt.Errorf("configure immutable machine assets: %w", err)
	}
	identities, err := jail.OpenIdentityRegistry(paths.SystemJailIdentitiesDir(), backend.Features().IdentitySpan)
	if err != nil {
		return nil, err
	}
	return vm.NewLauncher(vm.Config{
		OfferedVCPUs:         int(cfg.Offer.CPUVCPUs),
		Paths:                paths,
		KernelPath:           filepath.Clean(cfg.Assets.Kernel),
		InitrdPath:           filepath.Clean(cfg.Assets.Initrd),
		Backend:              backend,
		Identities:           identities,
		SerialConsole:        cfg.Guest.SerialConsole,
		TransparentHugePages: preflight.CheckTransparentHugePages() == nil,
		Logger:               logger,
	}), nil
}

type validatedConfig struct {
	disk      DiskConfig
	dataDir   string
	registry  *microvm.Registry
	transfers transfer.Policy
}

func (c Config) validated() (validatedConfig, error) {
	dataDir := strings.TrimSpace(c.DataDir)
	if dataDir == "" || !filepath.IsAbs(dataDir) {
		return validatedConfig{}, errors.New("microvm data directory must be an absolute path")
	}
	if c.Network.PoolSize < 0 || c.Network.PoolSize >= addressing.SlotCapacity() {
		return validatedConfig{}, fmt.Errorf("the sandbox network pool size must be between 0 and %d", addressing.SlotCapacity()-1)
	}
	if c.Builds.WorkspaceGiB <= 0 {
		return validatedConfig{}, errors.New("the builder workspace size must be positive")
	}
	disk := c.Disk.withDefaults()
	if disk.LowUsagePercent <= 0 || disk.LowUsagePercent >= disk.HighUsagePercent || disk.HighUsagePercent > maximumDiskUsagePercent {
		return validatedConfig{}, fmt.Errorf("the disk eviction thresholds must satisfy 0 < low (%d%%) < high (%d%%) <= %d%%",
			disk.LowUsagePercent, disk.HighUsagePercent, maximumDiskUsagePercent)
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
	return validatedConfig{dataDir: filepath.Clean(dataDir), registry: registry, transfers: transfers, disk: disk}, nil
}

func (c DiskConfig) withDefaults() DiskConfig {
	if c.HighUsagePercent == 0 && c.LowUsagePercent == 0 {
		return DiskConfig{HighUsagePercent: DefaultDiskHighUsagePercent, LowUsagePercent: DefaultDiskLowUsagePercent}
	}
	return c
}

func validateAssets(assets Assets) error {
	if err := assets.Isolation.Validate(); err != nil {
		return err
	}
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

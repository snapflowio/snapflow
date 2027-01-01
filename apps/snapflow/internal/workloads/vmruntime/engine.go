// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"time"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/supplychain/guestrelease"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const (
	guestPlatformPrefix   = "linux/"
	guestReleaseDirectory = "guest-releases"
)

func GuestPlatform(architecture string) string {
	return guestPlatformPrefix + architecture
}

type Config struct {
	DataDir              string
	Release              release.VerifiedRelease
	Hypervisor           HypervisorAsset
	GuestRegistryURL     string
	SerialConsoleEnabled bool
	MachineServicePorts  []uint16
	RestartSecrets       microvm.SecretEnvSource
	TemplateCacheEntries int
	TemplateCacheBytes   int64
	TemplateMaxUnusedAge time.Duration
	TemplateBuildLimit   int
	BuilderWorkspaceGiB  int64
	NetworkPoolSize      int
	Disk                 engine.DiskConfig
	Offer                microvm.Offer
	TrustedRegistryHosts []string
	Preflight            preflight.Report
	GPUs                 []microvm.GPU
	Logger               *slog.Logger
}

func Open(ctx context.Context, cfg Config) (*Runtime, error) {
	features, err := engine.IsolationFeatures(cfg.Hypervisor.Isolation)
	if err != nil {
		return nil, err
	}
	platform := GuestPlatform(runtime.GOARCH)
	manifest := cfg.Release.Manifest
	guestReleases := guestrelease.Resolver{
		CacheDirectory: filepath.Join(cfg.DataDir, guestReleaseDirectory), RegistryURL: cfg.GuestRegistryURL, Platform: platform,
	}
	guestRelease, err := guestReleases.Resolve(ctx, manifest.Guest.Reference, guest.ProtocolVersion)
	if err != nil {
		return nil, err
	}
	supported := supportedCapabilities(features, cfg.GPUs)
	for _, artifact := range requiredArtifacts(supported) {
		if !releaseSupportsArtifact(guestRelease, artifact) {
			return nil, fmt.Errorf("the signed guest release has no %s artifact", artifact)
		}
	}
	opened, err := engine.Open(ctx, engineConfig(cfg, guestRelease, supported), engine.WithLogger(cfg.Logger))
	if err != nil {
		return nil, fmt.Errorf("open microVM engine: %w", err)
	}
	prepared := opened.Prepared()
	kernelIdentity, err := fileIdentity(prepared.KernelPath)
	if err != nil {
		return nil, fmt.Errorf("identify prepared kernel: %w", err)
	}
	initrdIdentity, err := fileIdentity(prepared.InitrdPath)
	if err != nil {
		return nil, fmt.Errorf("identify prepared initrd: %w", err)
	}
	vmRuntime, err := newRuntime(runtimeConfig{
		Engine: opened, Preflight: cfg.Preflight,
		GuestReleaseDigest: guestRelease.Digest, PlatformArtifacts: selectArtifacts(guestRelease, prepared.Bundles),
		SupportedCapabilities: supported,
		KernelIdentity:        kernelIdentity, InitrdIdentity: initrdIdentity,
		Hypervisor:             cfg.Hypervisor,
		MachineReleaseVersion:  manifest.Version,
		MachineReleaseDigest:   cfg.Release.BundleDigest,
		ControlProtocolVersion: manifest.Guest.ControlProtocolVersion,
		MachineIdentity:        manifest.FileIdentity(release.RoleSnapflow),
		GuestPlatforms:         []string{platform},
		BuilderImage:           microvm.DefaultBuilderImage,
		BenchmarkImage:         guestRelease.BenchmarkImage,
		GuestRegistryURL:       cfg.GuestRegistryURL,
		GuestReleases:          guestReleases,
	})
	if err != nil {
		return nil, fmt.Errorf("initialize microVM workload runtime: %w", err)
	}
	return vmRuntime, nil
}

func EraseData(dataDirectory string) error {
	entries, err := os.ReadDir(dataDirectory)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("list the workload data directory: %w", err)
	}
	var failures error
	for _, entry := range entries {
		if entry.Name() == guestReleaseDirectory {
			continue
		}
		if err := os.RemoveAll(filepath.Join(dataDirectory, entry.Name())); err != nil {
			failures = errors.Join(failures, fmt.Errorf("erase %s: %w", entry.Name(), err))
		}
	}
	return failures
}

func DataErased(dataDirectory string) (bool, error) {
	entries, err := os.ReadDir(dataDirectory)
	if errors.Is(err, os.ErrNotExist) {
		return true, nil
	}
	if err != nil {
		return false, fmt.Errorf("list the workload data directory: %w", err)
	}
	return !slices.ContainsFunc(entries, func(entry os.DirEntry) bool { return entry.Name() != guestReleaseDirectory }), nil
}

func (runtime *Runtime) PrepareGuest(
	ctx context.Context, guestReference string, controlProtocol int, report func(microvm.BundleDownload),
) error {
	guestRelease, err := runtime.guestReleases.Resolve(ctx, guestReference, controlProtocol)
	if err != nil {
		return err
	}
	return runtime.engine.Images().PrepareGuest(ctx, guestRelease.Platform, guestRelease.Bundles, runtime.supportedCapabilities, report)
}

func engineConfig(
	cfg Config,
	guestRelease *guestrelease.Release,
	capabilities []guest.Feature,
) engine.Config {
	return engine.Config{
		DataDir: cfg.DataDir,
		Assets: engine.Assets{
			Isolation:         cfg.Hypervisor.Isolation,
			Hypervisor:        cfg.Hypervisor.Path,
			HypervisorVersion: cfg.Hypervisor.Version,
			Kernel:            cfg.Release.Assets.Kernel,
			Initrd:            cfg.Release.Assets.Initrd,
		},
		Guest: engine.GuestConfig{
			Capabilities:        capabilities,
			Bundles:             guestRelease.Bundles,
			RegistryURL:         cfg.GuestRegistryURL,
			SerialConsole:       cfg.SerialConsoleEnabled,
			MachineServicePorts: cfg.MachineServicePorts,
			RestartSecrets:      cfg.RestartSecrets,
		},
		Templates: engine.TemplateConfig{
			CacheEntries: cfg.TemplateCacheEntries,
			CacheBytes:   cfg.TemplateCacheBytes,
			MaxUnusedAge: cfg.TemplateMaxUnusedAge,
			BuildLimit:   cfg.TemplateBuildLimit,
		},
		Network: engine.NetworkConfig{PoolSize: cfg.NetworkPoolSize},
		Builds: engine.BuildConfig{
			Image:        microvm.DefaultBuilderImage,
			WorkspaceGiB: cfg.BuilderWorkspaceGiB,
		},
		Images: engine.ImageConfig{
			TrustedRegistryHosts: cfg.TrustedRegistryHosts,
			PinnedImages:         []string{guestRelease.BenchmarkImage},
		},
		Disk:  cfg.Disk,
		GPUs:  cfg.GPUs,
		Offer: cfg.Offer,
	}
}

func supportedCapabilities(features microvm.Features, gpus []microvm.GPU) []guest.Feature {
	supported := []guest.Feature{guest.FeatureDesktop}
	if features.Docker {
		supported = append(supported, guest.FeatureDocker)
	}
	if len(gpus) > 0 {
		supported = append(supported, engine.GPUFeatures()...)
	}
	slices.Sort(supported)
	return supported
}

func requiredArtifacts(capabilities []guest.Feature) []string {
	required := []string{guestspec.DesktopArtifactName}
	if slices.Contains(capabilities, guest.FeatureDocker) {
		required = append(required, guestspec.DockerArtifactName)
	}
	if slices.Contains(capabilities, guest.FeatureGPU) {
		required = append(required, guestspec.GPUArtifactName)
	}
	return required
}

func selectArtifacts(guestRelease *guestrelease.Release, bundles []microvm.PreparedBundle) []guestrelease.Artifact {
	selected := make([]guestrelease.Artifact, 0, len(bundles))
	for _, prepared := range bundles {
		for _, candidate := range guestRelease.Artifacts {
			if candidate.Name == prepared.Name {
				selected = append(selected, candidate)
				break
			}
		}
	}
	return selected
}

func releaseSupportsArtifact(guestRelease *guestrelease.Release, name string) bool {
	for _, artifact := range guestRelease.Artifacts {
		if artifact.Name == name {
			return true
		}
	}
	return false
}

func fileIdentity(filePath string) (identity string, resultErr error) {
	file, err := os.Open(filePath)
	if err != nil {
		return "", err
	}
	defer func() {
		if err := file.Close(); err != nil {
			resultErr = errors.Join(resultErr, err)
		}
	}()
	computed, err := digest.SHA256.FromReader(file)
	if err != nil {
		return "", err
	}
	return computed.String(), nil
}

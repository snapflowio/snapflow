// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"runtime"
	"slices"
	"time"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/supplychain/guestrelease"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const fileIdentityPrefix = "sha256:"

type Config struct {
	DataDir                string
	Release                release.VerifiedRelease
	GuestRegistryURL       string
	DesktopEnabled         bool
	SerialConsoleEnabled   bool
	MachineServicePorts    []uint16
	TemplateCacheEntries   int
	TemplateCacheBytes     int64
	TemplateMaxUnusedAge   time.Duration
	TemplateBuildLimit     int
	TemplatePoolSize       int
	BuilderWorkspaceGiB    int64
	NetworkPoolSize        int
	Offer                  microvm.Offer
	TrustedTransferOrigins []string
	TrustedRegistryHosts   []string
	BuildLogPath           func(string) (string, error)
	Preflight              preflight.Report
	GPUs                   microvm.GPUInventory
	Logger                 *slog.Logger
}

func Open(ctx context.Context, cfg Config) (*Runtime, error) {
	platform := runtime.GOOS + "/" + runtime.GOARCH
	manifest := cfg.Release.Manifest
	guestRelease, err := guestrelease.Resolve(ctx, manifest.Guest.Reference, cfg.GuestRegistryURL, platform)
	if err != nil {
		return nil, err
	}
	if cfg.DesktopEnabled && !releaseSupportsArtifact(guestRelease, guestspec.DesktopArtifactName) {
		return nil, errors.New("microVM desktop support is enabled but the signed guest release has no desktop extension")
	}
	supported := supportedCapabilities(cfg.DesktopEnabled)
	opened, err := engine.Open(ctx, engineConfig(cfg, guestRelease, platform, supported), engine.WithLogger(cfg.Logger))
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
	sandboxRuntime, err := newRuntime(runtimeConfig{
		Engine: opened, Preflight: cfg.Preflight,
		GuestReleaseDigest: guestRelease.Digest, PlatformArtifacts: selectArtifacts(guestRelease, prepared.Bundles),
		SupportedCapabilities: supported,
		KernelIdentity:        kernelIdentity, InitrdIdentity: initrdIdentity,
		CloudHypervisorVersion:  manifest.FileVersion(release.RoleCloudHypervisor),
		MachineReleaseVersion:   manifest.Version,
		MachineReleaseDigest:    cfg.Release.BundleDigest,
		ControlProtocolVersion:  manifest.Guest.ControlProtocolVersion,
		MachineIdentity:         manifest.FileIdentity(release.RoleSnapflow),
		CloudHypervisorIdentity: manifest.FileIdentity(release.RoleCloudHypervisor),
		GuestPlatforms:          []string{platform},
		BuilderImage:            microvm.DefaultBuilderImage,
		BenchmarkImage:          guestRelease.BenchmarkImage,
		GuestRegistryURL:        cfg.GuestRegistryURL,
	})
	if err != nil {
		return nil, fmt.Errorf("initialize microVM workload runtime: %w", err)
	}
	return sandboxRuntime, nil
}

func engineConfig(
	cfg Config,
	guestRelease *guestrelease.Release,
	platform string,
	capabilities []guest.SandboxCapability,
) engine.Config {
	return engine.Config{
		DataDir: cfg.DataDir,
		Assets: engine.Assets{
			CloudHypervisor:        cfg.Release.Assets.CloudHypervisor,
			CloudHypervisorVersion: cfg.Release.Manifest.FileVersion(release.RoleCloudHypervisor),
			Kernel:                 cfg.Release.Assets.Kernel,
			Initrd:                 cfg.Release.Assets.Initrd,
		},
		Guest: engine.GuestConfig{
			Platform:            platform,
			Capabilities:        capabilities,
			Bundles:             guestRelease.Bundles,
			RegistryURL:         cfg.GuestRegistryURL,
			SerialConsole:       cfg.SerialConsoleEnabled,
			MachineServicePorts: cfg.MachineServicePorts,
		},
		Templates: engine.TemplateConfig{
			CacheEntries: cfg.TemplateCacheEntries,
			CacheBytes:   cfg.TemplateCacheBytes,
			MaxUnusedAge: cfg.TemplateMaxUnusedAge,
			BuildLimit:   cfg.TemplateBuildLimit,
			PoolSize:     cfg.TemplatePoolSize,
		},
		Network: engine.NetworkConfig{PoolSize: cfg.NetworkPoolSize},
		Builds: engine.BuildConfig{
			Image:        microvm.DefaultBuilderImage,
			WorkspaceGiB: cfg.BuilderWorkspaceGiB,
			LogPath:      cfg.BuildLogPath,
		},
		Images: engine.ImageConfig{
			TrustedRegistryHosts: cfg.TrustedRegistryHosts,
			PinnedImages:         []string{guestRelease.BenchmarkImage},
		},
		Transfers: engine.TransferConfig{TrustedOrigins: cfg.TrustedTransferOrigins},
		GPUs:      cfg.GPUs,
		Offer:     cfg.Offer,
	}
}

func supportedCapabilities(desktopEnabled bool) []guest.SandboxCapability {
	supported := []guest.SandboxCapability{guest.SandboxCapabilityDeveloperTools}
	if desktopEnabled {
		supported = append(supported, guest.SandboxCapabilityDesktop)
		slices.Sort(supported)
	}
	return supported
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
	hash := sha256.New()
	if _, err := io.Copy(hash, file); err != nil {
		return "", err
	}
	return fileIdentityPrefix + hex.EncodeToString(hash.Sum(nil)), nil
}

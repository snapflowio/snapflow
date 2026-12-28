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
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/distribution/reference"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/supplychain/guestrelease"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	initialLifecycleGeneration     = 1
	initialSpecificationGeneration = 0
	toolboxReadinessTimeout        = 30 * time.Second
	workloadNameLabel              = "snapflow.io/workload.name"
	templateContainerName          = "sandbox"
	snapshotDefaultProject         = "snapflow"
	storageRecoveryIncrement       = int64(5)
	storageRecoveryMaximum         = int64(10)
	percentageBase                 = int64(100)
	pausedRuntimeUsageState        = "paused"
	observedStatusSchema           = "WorkloadObservedStatus"
	daemonVersionProperty          = "daemonVersion"
)

type runtimeConfig struct {
	Engine                 *engine.Engine
	Preflight              preflight.Report
	GuestReleaseDigest     string
	PlatformArtifacts      []guestrelease.Artifact
	SupportedCapabilities  []guest.Feature
	KernelIdentity         string
	InitrdIdentity         string
	GuestPlatforms         []string
	HypervisorVersion      string
	MachineReleaseVersion  string
	MachineReleaseDigest   string
	ControlProtocolVersion int
	MachineIdentity        string
	HypervisorIdentity     string
	BuilderImage           string
	BenchmarkImage         string
	GuestRegistryURL       string
	GuestReleases          guestrelease.Resolver
}

type Runtime struct {
	engine                 *engine.Engine
	preflight              preflight.Report
	guestReleaseDigest     string
	platformArtifacts      []guestrelease.Artifact
	supportedCapabilities  []guest.Feature
	kernelIdentity         string
	initrdIdentity         string
	guestPlatforms         []string
	hypervisorVersion      string
	machineReleaseVersion  string
	machineReleaseDigest   string
	controlProtocolVersion int
	machineIdentity        string
	hypervisorIdentity     string
	builderImage           string
	benchmarkImage         string
	guestRegistry          *microvm.Registry
	guestRegistryHost      string
	guestReleases          guestrelease.Resolver
	daemonVersionLimit     int
}

func newRuntime(cfg runtimeConfig) (*Runtime, error) {
	if cfg.Engine == nil {
		return nil, errors.New("microVM engine is required")
	}
	releaseDigest := strings.TrimSpace(cfg.GuestReleaseDigest)
	if _, err := digest.Parse(releaseDigest); err != nil {
		return nil, fmt.Errorf("guest release digest must be an immutable OCI digest: %w", err)
	}
	if len(cfg.PlatformArtifacts) == 0 {
		return nil, errors.New("at least one prepared guest platform artifact is required")
	}
	if len(cfg.GuestPlatforms) == 0 {
		return nil, errors.New("at least one guest platform is required")
	}
	if strings.TrimSpace(cfg.BuilderImage) == "" {
		return nil, errors.New("builder image is required")
	}
	if err := requireDigestPinned(cfg.BenchmarkImage); err != nil {
		return nil, fmt.Errorf("benchmark image: %w", err)
	}
	guestRegistry, err := url.Parse(strings.TrimSpace(cfg.GuestRegistryURL))
	if err != nil || guestRegistry.Host == "" {
		return nil, errors.New("guest registry URL must be an absolute origin")
	}
	identities := []string{
		cfg.MachineReleaseDigest,
		cfg.MachineIdentity,
		cfg.HypervisorIdentity,
		cfg.KernelIdentity,
		cfg.InitrdIdentity,
	}
	for _, identity := range identities {
		if _, err := release.ParseSHA256(identity); err != nil {
			return nil, fmt.Errorf("the Snapflow release and asset identities must be SHA-256 digests: %w", err)
		}
	}
	supportedCapabilities, err := guest.NormalizeFeatures(cfg.SupportedCapabilities)
	if err != nil {
		return nil, fmt.Errorf("supported workload capabilities: %w", err)
	}
	daemonVersionLimit, err := apivalidation.MaximumLength(observedStatusSchema, daemonVersionProperty)
	if err != nil {
		return nil, err
	}

	return &Runtime{
		engine:                 cfg.Engine,
		preflight:              cfg.Preflight,
		guestReleaseDigest:     releaseDigest,
		platformArtifacts:      clonePlatformArtifacts(cfg.PlatformArtifacts),
		supportedCapabilities:  supportedCapabilities,
		kernelIdentity:         strings.TrimSpace(cfg.KernelIdentity),
		initrdIdentity:         strings.TrimSpace(cfg.InitrdIdentity),
		guestPlatforms:         slices.Clone(cfg.GuestPlatforms),
		hypervisorVersion:      strings.TrimSpace(cfg.HypervisorVersion),
		machineReleaseVersion:  strings.TrimSpace(cfg.MachineReleaseVersion),
		machineReleaseDigest:   strings.TrimSpace(cfg.MachineReleaseDigest),
		controlProtocolVersion: cfg.ControlProtocolVersion,
		machineIdentity:        strings.TrimSpace(cfg.MachineIdentity),
		hypervisorIdentity:     strings.TrimSpace(cfg.HypervisorIdentity),
		builderImage:           strings.TrimSpace(cfg.BuilderImage),
		benchmarkImage:         strings.TrimSpace(cfg.BenchmarkImage),
		guestRegistry:          &microvm.Registry{URL: guestRegistry.String()},
		guestRegistryHost:      guestRegistry.Host,
		guestReleases:          cfg.GuestReleases,
		daemonVersionLimit:     daemonVersionLimit,
	}, nil
}

func (runtime *Runtime) Run(ctx context.Context) error {
	return runtime.engine.Run(ctx)
}

func (runtime *Runtime) Shutdown(ctx context.Context) error {
	return runtime.engine.Shutdown(ctx)
}

func (runtime *Runtime) BuilderImage() string {
	return runtime.builderImage
}

func (runtime *Runtime) BenchmarkImage() string {
	return runtime.benchmarkImage
}

func requireDigestPinned(image string) error {
	named, err := reference.ParseNormalizedNamed(strings.TrimSpace(image))
	if err != nil {
		return err
	}
	if _, pinned := named.(reference.Digested); !pinned {
		return errors.New("the image must be pinned by digest")
	}
	return nil
}

func capabilitiesAreSupported(requested, supported []guest.Feature) bool {
	for _, capability := range requested {
		if !slices.Contains(supported, capability) {
			return false
		}
	}
	return true
}

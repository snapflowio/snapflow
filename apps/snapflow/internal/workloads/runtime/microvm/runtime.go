// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package microvm

import (
	"errors"
	"fmt"
	"net/url"
	"slices"
	"strings"
	"time"

	distributionreference "github.com/distribution/reference"
	"github.com/opencontainers/go-digest"
	microvmgo "github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/host"
	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/types"
	sandboxruntime "github.com/snapflowio/snapflow/internal/workloads/runtime"
)

const (
	initialLifecycleGeneration     = 1
	initialSpecificationGeneration = 0
	toolboxReadinessTimeout        = 30 * time.Second
	profileLabel                   = hypervisor.InstanceProfileLabel
	sandboxNameLabel               = "snapflow.io/sandbox.name"
	snapshotDefaultProject         = "snapflow"
	storageRecoveryIncrement       = int64(5)
	storageRecoveryMaximum         = int64(10)
	percentageBase                 = int64(100)
	pausedRuntimeUsageState        = "paused"
)

type RuntimeConfig struct {
	Engine                  *microvmgo.Runtime
	Preflight               host.PreflightReport
	GuestReleaseDigest      string
	PlatformArtifacts       []sandboxruntime.PlatformArtifact
	SupportedCapabilities   []guest.SandboxCapability
	KernelIdentity          string
	InitrdIdentity          string
	GuestPlatforms          []string
	ToolboxReadinessTimeout time.Duration
	FirecrackerVersion      string
	CloudHypervisorVersion  string
	MachineReleaseVersion   string
	MachineReleaseDigest    string
	ControlProtocolVersion  int
	MachineIdentity         string
	FirecrackerIdentity     string
	CloudHypervisorIdentity string
	BuilderImage            string
	BenchmarkImage          string
	GuestRegistryURL        string
}

var _ sandboxruntime.SandboxRuntime = (*Runtime)(nil)

type Runtime struct {
	engine                  *microvmgo.Runtime
	preflight               host.PreflightReport
	guestReleaseDigest      string
	platformArtifacts       []sandboxruntime.PlatformArtifact
	supportedCapabilities   []guest.SandboxCapability
	kernelIdentity          string
	initrdIdentity          string
	guestPlatforms          []string
	toolboxReadinessTimeout time.Duration
	firecrackerVersion      string
	cloudHypervisorVersion  string
	machineReleaseVersion   string
	machineReleaseDigest    string
	controlProtocolVersion  int
	machineIdentity         string
	firecrackerIdentity     string
	cloudHypervisorIdentity string
	builderImage            string
	benchmarkImage          string
	guestRegistry           *types.Registry
	guestRegistryHost       string
}

func NewRuntime(cfg RuntimeConfig) (*Runtime, error) {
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
		cfg.FirecrackerIdentity,
		cfg.CloudHypervisorIdentity,
		cfg.KernelIdentity,
		cfg.InitrdIdentity,
	}
	for _, identity := range identities {
		if parsed, err := digest.Parse(strings.TrimSpace(identity)); err != nil || parsed.Algorithm() != digest.SHA256 {
			return nil, errors.New("the Snapflow release and host asset identities must be SHA-256 digests")
		}
	}
	supportedCapabilities, err := guest.NormalizeSandboxCapabilities(cfg.SupportedCapabilities)
	if err != nil {
		return nil, fmt.Errorf("supported sandbox capabilities: %w", err)
	}
	timeout := cfg.ToolboxReadinessTimeout
	if timeout <= 0 {
		timeout = toolboxReadinessTimeout
	}

	return &Runtime{
		engine:                  cfg.Engine,
		preflight:               cfg.Preflight,
		guestReleaseDigest:      releaseDigest,
		platformArtifacts:       clonePlatformArtifacts(cfg.PlatformArtifacts),
		supportedCapabilities:   supportedCapabilities,
		kernelIdentity:          strings.TrimSpace(cfg.KernelIdentity),
		initrdIdentity:          strings.TrimSpace(cfg.InitrdIdentity),
		guestPlatforms:          slices.Clone(cfg.GuestPlatforms),
		toolboxReadinessTimeout: timeout,
		firecrackerVersion:      strings.TrimSpace(cfg.FirecrackerVersion),
		cloudHypervisorVersion:  strings.TrimSpace(cfg.CloudHypervisorVersion),
		machineReleaseVersion:   strings.TrimSpace(cfg.MachineReleaseVersion),
		machineReleaseDigest:    strings.TrimSpace(cfg.MachineReleaseDigest),
		controlProtocolVersion:  cfg.ControlProtocolVersion,
		machineIdentity:         strings.TrimSpace(cfg.MachineIdentity),
		firecrackerIdentity:     strings.TrimSpace(cfg.FirecrackerIdentity),
		cloudHypervisorIdentity: strings.TrimSpace(cfg.CloudHypervisorIdentity),
		builderImage:            strings.TrimSpace(cfg.BuilderImage),
		benchmarkImage:          strings.TrimSpace(cfg.BenchmarkImage),
		guestRegistry:           &types.Registry{URL: guestRegistry.String()},
		guestRegistryHost:       guestRegistry.Host,
	}, nil
}

func (runtime *Runtime) BuilderImage() string {
	return runtime.builderImage
}

func (runtime *Runtime) BenchmarkImage() string {
	return runtime.benchmarkImage
}

func requireDigestPinned(image string) error {
	named, err := distributionreference.ParseNormalizedNamed(strings.TrimSpace(image))
	if err != nil {
		return err
	}
	if _, pinned := named.(distributionreference.Digested); !pinned {
		return errors.New("the image must be pinned by digest")
	}
	return nil
}

func capabilitiesAreSupported(requested, supported []guest.SandboxCapability) bool {
	for _, capability := range requested {
		if !slices.Contains(supported, capability) {
			return false
		}
	}
	return true
}

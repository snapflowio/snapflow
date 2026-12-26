// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package guestrelease

import (
	"errors"
	"fmt"
	"strings"

	"github.com/distribution/reference"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
)

const (
	BenchmarkArtifactName      = "benchmark"
	desktopAuthorizationHeader = "Authorization"
	desktopProjectEnvironment  = "SNAPFLOW_DESKTOP_PROJECT_DIR"
)

type releaseConfig struct {
	Version        string
	Digest         string
	Platform       string
	CoreImage      string
	DesktopImage   string
	DockerImage    string
	GPUImage       string
	BenchmarkImage string
}

type Artifact struct {
	Name            string
	Digest          string
	Platform        string
	Capabilities    []string
	ProtocolVersion int
}

type Release struct {
	Digest         string
	Version        string
	Platform       string
	Bundles        []guest.Bundle
	Artifacts      []Artifact
	BenchmarkImage string
}

func newRelease(cfg releaseConfig) (*Release, error) {
	version := strings.TrimSpace(cfg.Version)
	if version == "" {
		return nil, errors.New("guest release version is required")
	}
	releaseDigest, err := release.ParseSHA256(cfg.Digest)
	if err != nil {
		return nil, fmt.Errorf("guest release digest: %w", err)
	}
	platform := strings.TrimSpace(cfg.Platform)
	if platform == "" {
		return nil, errors.New("guest release platform is required")
	}
	coreDigest, err := immutableImageDigest(cfg.CoreImage)
	if err != nil {
		return nil, fmt.Errorf("core artifact: %w", err)
	}
	if _, err := immutableImageDigest(cfg.BenchmarkImage); err != nil {
		return nil, fmt.Errorf("benchmark artifact: %w", err)
	}
	desktopImage := strings.TrimSpace(cfg.DesktopImage)
	bundles := []guest.Bundle{coreBundle(version, releaseDigest.String(), strings.TrimSpace(cfg.CoreImage), desktopImage)}
	artifacts := []Artifact{{
		Name: guestspec.CoreArtifactName, Digest: coreDigest.String(), Platform: platform,
		ProtocolVersion: guest.ProtocolVersion,
	}}
	if desktopImage != "" {
		desktopDigest, err := immutableImageDigest(desktopImage)
		if err != nil {
			return nil, fmt.Errorf("desktop artifact: %w", err)
		}
		bundles = append(bundles, desktopBundle(version, releaseDigest.String(), desktopImage))
		artifacts = append(artifacts, Artifact{
			Name: guestspec.DesktopArtifactName, Digest: desktopDigest.String(), Platform: platform,
			Capabilities:    []string{string(guest.FeatureDesktop)},
			ProtocolVersion: guest.ProtocolVersion,
		})
	}
	if dockerImage := strings.TrimSpace(cfg.DockerImage); dockerImage != "" {
		dockerDigest, err := immutableImageDigest(dockerImage)
		if err != nil {
			return nil, fmt.Errorf("docker artifact: %w", err)
		}
		bundles = append(bundles, dockerBundle(version, releaseDigest.String(), dockerImage))
		artifacts = append(artifacts, Artifact{
			Name: guestspec.DockerArtifactName, Digest: dockerDigest.String(), Platform: platform,
			Capabilities:    []string{string(guest.FeatureDocker)},
			ProtocolVersion: guest.ProtocolVersion,
		})
	}
	if gpuImage := strings.TrimSpace(cfg.GPUImage); gpuImage != "" {
		gpuDigest, err := immutableImageDigest(gpuImage)
		if err != nil {
			return nil, fmt.Errorf("GPU driver artifact: %w", err)
		}
		bundles = append(bundles, gpuBundle(version, releaseDigest.String(), gpuImage))
		artifacts = append(artifacts, Artifact{
			Name: guestspec.GPUArtifactName, Digest: gpuDigest.String(), Platform: platform,
			Capabilities:    []string{string(guest.FeatureGPU)},
			ProtocolVersion: guest.ProtocolVersion,
		})
	}
	if err := guest.ValidateBundles(bundles); err != nil {
		return nil, fmt.Errorf("validate guest release bundles: %w", err)
	}

	return &Release{
		Digest: releaseDigest.String(), Version: version, Platform: platform,
		Bundles:        bundles,
		Artifacts:      artifacts,
		BenchmarkImage: strings.TrimSpace(cfg.BenchmarkImage),
	}, nil
}

func coreBundle(version, releaseDigest, image, desktopImage string) guest.Bundle {
	return guest.Bundle{
		Name: guestspec.CoreArtifactName, Version: version, ReleaseDigest: releaseDigest,
		Image: image, Required: true,
		MountPath: guestspec.CoreMountPath,
		Components: []guest.Manifest{{
			Name: guestspec.CoreArtifactName, Version: version, GuestPath: guestspec.GuestDaemonPath,
			Activation: guest.ActivationRequired, ProtocolVersion: guest.ProtocolVersion,
			LifecycleSocket: guestspec.LifecycleSocket,
			Capabilities:    []guest.Capability{guest.CapabilityWorkloadInit},
			EnvSources: map[string]guest.EnvironmentSource{
				guestspec.SandboxUserEnvironment: guest.EnvironmentSourceSandboxOSUser,
				guestspec.ProjectDirEnvironment:  guest.EnvironmentSourceSandboxWorkdir,
			},
			Services: []guest.Service{
				{
					Name: guestspec.ToolboxService, Port: guestspec.ToolboxPort,
					AuthHeader: guestspec.AuthHeader, Credential: true,
					HealthPath: toolboxapi.VersionPath,
				},
				{Name: guestspec.SSHService, Port: guestspec.SSHPort, Credential: true},
				{
					Name: guestspec.TerminalService, Port: guestspec.TerminalPort,
					AuthHeader: guestspec.AuthHeader, Credential: true,
				},
			},
			CapabilityExtensions: coreCapabilityExtensions(desktopImage),
		}},
	}
}

func desktopBundle(version, releaseDigest, image string) guest.Bundle {
	return guest.Bundle{
		Name: guestspec.DesktopArtifactName, Version: version, ReleaseDigest: releaseDigest,
		Image:        image,
		Capabilities: []guest.Feature{guest.FeatureDesktop},
		MountPath:    guestspec.DesktopMountPath,
		Components: []guest.Manifest{{
			Name: guestspec.DesktopArtifactName, Version: version, GuestPath: guestspec.ComputerUsePluginPath,
			Activation:      guest.ActivationOnDemand,
			Feature:         guest.FeatureDesktop,
			ProtocolVersion: guest.ProtocolVersion,
		}},
	}
}

func dockerBundle(version, releaseDigest, image string) guest.Bundle {
	return guest.Bundle{
		Name: guestspec.DockerArtifactName, Version: version, ReleaseDigest: releaseDigest,
		Image:        image,
		Capabilities: []guest.Feature{guest.FeatureDocker},
		MountPath:    guestspec.DockerMountPath,
		Components: []guest.Manifest{{
			Name: guestspec.DockerArtifactName, Version: version, GuestPath: guestspec.DockerEnginePath,
			Args: []string{
				"--host=unix://" + guest.DockerEngineSocketPath,
				"--host=unix://" + guest.DockerEngineLocalSocketPath,
				"--data-root=" + guest.DockerEngineDataRoot,
				"--cgroup-parent=" + guest.DockerEngineCgroupParent,
				"--ip6tables=false",
				"--log-level=warn",
			},
			Activation:      guest.ActivationOnDemand,
			Feature:         guest.FeatureDocker,
			ProtocolVersion: guest.ProtocolVersion,
		}},
	}
}

func gpuBundle(version, releaseDigest, image string) guest.Bundle {
	return guest.Bundle{
		Name: guestspec.GPUArtifactName, Version: version, ReleaseDigest: releaseDigest,
		Image:        image,
		Capabilities: []guest.Feature{guest.FeatureGPU},
		MountPath:    guest.GPUDriverMountPath,
	}
}

func coreCapabilityExtensions(desktopImage string) []guest.CapabilityExtension {
	if desktopImage == "" {
		return nil
	}
	return []guest.CapabilityExtension{{
		Feature: guest.FeatureDesktop,
		EnvSources: map[string]guest.EnvironmentSource{
			desktopProjectEnvironment: guest.EnvironmentSourceSandboxWorkdir,
		},
		Services: []guest.Service{{
			Name: guestspec.DesktopService, Port: guestspec.DesktopPort,
			AuthHeader: desktopAuthorizationHeader,
			AuthScheme: guest.ServiceAuthBasic,
			Credential: true,
			Loopback:   true,
		}},
	}}
}

func immutableImageDigest(image string) (digest.Digest, error) {
	named, err := reference.ParseNormalizedNamed(strings.TrimSpace(image))
	if err != nil {
		return "", fmt.Errorf("parse OCI image reference: %w", err)
	}
	digested, ok := named.(reference.Digested)
	if !ok {
		return "", errors.New("image OCI reference must be digest-pinned")
	}
	return release.ParseSHA256(digested.Digest().String())
}

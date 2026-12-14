// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandboxruntime

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"slices"
	"strings"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/supplychain/guestrelease"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

type ServiceHealth struct {
	Name    string
	Healthy bool
	Error   error
}

type Capabilities struct {
	KVMAvailable            bool
	CgroupV2Available       bool
	CloudHypervisorVersion  string
	MachineReleaseVersion   string
	MachineReleaseDigest    string
	ControlProtocolVersion  int
	MachineIdentity         string
	CloudHypervisorIdentity string
	KernelIdentity          string
	InitrdIdentity          string
	GuestPlatforms          []string
	PreparedImageDigests    []string
	PreparedTemplateKeys    []string
	GuestReleaseDigest      string
	PlatformArtifacts       []guestrelease.Artifact
	Features                []string
	WorkloadFeatures        []string
	BuilderImage            string
}

func (runtime *Runtime) UsageSample(ctx context.Context, id string) (microvm.UsageSample, error) {
	sample, err := runtime.engine.Instances().Usage(ctx, id)
	if err != nil {
		return microvm.UsageSample{}, err
	}
	if sample.State == microvm.StateStandby.String() {
		sample.State = pausedRuntimeUsageState
	}
	return sample, nil
}

func (runtime *Runtime) DialPort(
	ctx context.Context,
	id string,
	target microvm.PortTarget,
) (net.Conn, error) {
	return runtime.engine.Instances().DialPort(ctx, id, target)
}

func (runtime *Runtime) Health(ctx context.Context) []ServiceHealth {
	health := ServiceHealth{Name: "microvm", Healthy: runtime.preflight.KVMAvailable}
	if !runtime.preflight.KVMAvailable {
		health.Error = errors.New("KVM is unavailable on this machine")
		return []ServiceHealth{health}
	}
	if _, err := runtime.engine.Allocated(ctx); err != nil {
		health.Healthy = false
		health.Error = fmt.Errorf("read microVM resource allocation: %w", err)
	}
	return []ServiceHealth{health}
}

func (runtime *Runtime) GuestServiceTarget(ctx context.Context, instanceID, serviceName string) (microvm.ProxyTarget, error) {
	return runtime.engine.Instances().ServiceTarget(ctx, instanceID, serviceName)
}

func (runtime *Runtime) Allocated(ctx context.Context) (microvm.Allocation, error) {
	return runtime.engine.Allocated(ctx)
}

func (runtime *Runtime) SupportAllocation(ctx context.Context) (microvm.Allocation, error) {
	return runtime.engine.SupportAllocation(ctx)
}

func (runtime *Runtime) Capacity(ctx context.Context) (microvm.Capacity, error) {
	return runtime.engine.Capacity(ctx)
}

func (runtime *Runtime) ImageCount(ctx context.Context) (int, error) {
	return runtime.engine.Images().Count(ctx)
}

func (runtime *Runtime) Inventory(ctx context.Context) ([]microvm.Observation, error) {
	return runtime.engine.Instances().List(ctx)
}

func (runtime *Runtime) Observe(ctx context.Context, id string) (microvm.Observation, error) {
	return runtime.engine.Instances().Observe(ctx, id)
}

func (runtime *Runtime) Capabilities(ctx context.Context) (Capabilities, error) {
	preparedImageDigests, err := runtime.engine.Images().Digests(ctx)
	if err != nil {
		return Capabilities{}, err
	}
	preparedTemplateKeys, err := runtime.engine.Templates().Keys(ctx)
	if err != nil {
		return Capabilities{}, err
	}
	return Capabilities{
		KVMAvailable:            runtime.preflight.KVMAvailable,
		CgroupV2Available:       runtime.preflight.CgroupV2Available,
		CloudHypervisorVersion:  runtime.cloudHypervisorVersion,
		MachineReleaseVersion:   runtime.machineReleaseVersion,
		MachineReleaseDigest:    runtime.machineReleaseDigest,
		ControlProtocolVersion:  runtime.controlProtocolVersion,
		MachineIdentity:         runtime.machineIdentity,
		CloudHypervisorIdentity: runtime.cloudHypervisorIdentity,
		KernelIdentity:          runtime.kernelIdentity,
		InitrdIdentity:          runtime.initrdIdentity,
		GuestPlatforms:          slices.Clone(runtime.guestPlatforms),
		PreparedImageDigests:    preparedImageDigests,
		PreparedTemplateKeys:    preparedTemplateKeys,
		GuestReleaseDigest:      runtime.guestReleaseDigest,
		PlatformArtifacts:       clonePlatformArtifacts(runtime.platformArtifacts),
		Features:                runtimeFeatures(runtime.preflight),
		WorkloadFeatures:        []string{guest.WorkloadLifecycleFeatureV1},
		BuilderImage:            runtime.builderImage,
	}, nil
}

func runtimeFeatures(report preflight.Report) []string {
	features := []string{
		string(apiclient.MachineRuntimeFeatureCheckpoint),
		string(apiclient.MachineRuntimeFeatureGuestService),
		string(apiclient.MachineRuntimeFeatureNetworkPolicy),
		string(apiclient.MachineRuntimeFeaturePause),
		string(apiclient.MachineRuntimeFeatureRuntimePort),
		string(apiclient.MachineRuntimeFeatureVolume),
	}
	if report.TemplateAvailable {
		features = append(features, string(apiclient.MachineRuntimeFeaturePreparedTemplate))
	}
	return features
}

func (runtime *Runtime) toolboxVersion(ctx context.Context, instanceID string) (string, error) {
	target, err := runtime.engine.Instances().ServiceTarget(ctx, instanceID, guestspec.ToolboxService)
	if err != nil {
		return "", err
	}
	readinessCtx, cancel := context.WithTimeout(ctx, toolboxReadinessTimeout)
	defer cancel()
	var payload toolboxapi.VersionResponse
	if err := CallGuestService(readinessCtx, target, http.MethodGet, toolboxapi.VersionPath, nil, &payload); err != nil {
		return "", fmt.Errorf("read the toolbox version: %w", err)
	}
	version := strings.TrimSpace(payload.Version)
	if version == "" {
		return "", errors.New("toolbox version response is missing version")
	}
	if len(version) > runtime.daemonVersionLimit {
		return "", fmt.Errorf("toolbox version is longer than %d bytes", runtime.daemonVersionLimit)
	}
	return version, nil
}

func clonePlatformArtifacts(source []guestrelease.Artifact) []guestrelease.Artifact {
	result := make([]guestrelease.Artifact, len(source))
	for index, artifact := range source {
		result[index] = artifact
		result[index].Capabilities = slices.Clone(artifact.Capabilities)
	}
	return result
}

func (runtime *Runtime) AbuseSample(ctx context.Context, id string) (microvm.AbuseSample, error) {
	return runtime.engine.Instances().AbuseSample(ctx, id)
}

func (runtime *Runtime) ReleasedConnections() microvm.ConnectionReleases {
	return runtime.engine.Network().ReleasedConnections()
}

func (runtime *Runtime) SetTrafficPolicy(ctx context.Context, policy microvm.TrafficPolicy) error {
	return runtime.engine.Network().SetTrafficPolicy(ctx, policy)
}

func (runtime *Runtime) SetPublicAddresses(ctx context.Context, addresses []netip.Addr) error {
	return runtime.engine.Network().SetPublicAddresses(ctx, addresses)
}

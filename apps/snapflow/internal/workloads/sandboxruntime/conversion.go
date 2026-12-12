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
	"maps"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	sandboxRestartBackoff     = 10 * time.Second
	sandboxRestartMaxBackoff  = 5 * time.Minute
	sandboxRestartStableAfter = 10 * time.Minute
	sandboxRestartMaxAttempts = 5
)

func toMicroVMCreateRequest(request MaterializeRequest) (microvm.CreateRequest, error) {
	if request.Assignment.Generation == 0 {
		return microvm.CreateRequest{}, errors.New("assignment generation must be positive")
	}
	spec := request.Spec
	if err := validateSandboxMode(spec.Mode); err != nil {
		return microvm.CreateRequest{}, err
	}
	resources := spec.Resources
	guestValues, directIO := splitDirectIO(spec.Capabilities)
	capabilities, err := toMicroVMCapabilities(guestValues)
	if err != nil {
		return microvm.CreateRequest{}, err
	}
	image, entrypoint, err := sourceImage(spec)
	if err != nil {
		return microvm.CreateRequest{}, err
	}
	workloadSpec, err := toMicroVMWorkload(spec.Workload)
	if err != nil {
		return microvm.CreateRequest{}, err
	}
	network := spec.Network
	createRequest := microvm.CreateRequest{
		ID: request.Assignment.SandboxID, UserID: spec.UserId, Image: image, OSUser: osUser(spec),
		CPUQuota: int64(resources.CpuQuota), GPUQuota: int64(resources.GpuQuota),
		MemoryQuota: int64(resources.MemoryQuota), StorageQuota: int64(resources.StorageQuota),
		Env: maps.Clone(spec.Env), SecretEnv: secretEnvironment(request.Secrets),
		Labels:          runtimeLabels(spec),
		NetworkBlockAll: &network.BlockAll, NetworkAllowList: network.AllowList,
		DomainAllowList:         network.DomainAllowList,
		EgressBandwidthBPS:      unsignedPointer[uint64](network.EgressBandwidthBps),
		IngressBandwidthBPS:     unsignedPointer[uint64](network.IngressBandwidthBps),
		NewConnectionsPerSecond: unsignedPointer[uint32](network.NewConnectionsPerSecond),
		TrafficExempt:           request.MachineCanary,
		NetworkName:             sandboxName(spec), Entrypoint: entrypoint,
		ImagePullPolicy: microvm.PullNever,
		RestartPolicy:   sandboxRestartPolicy(), Workload: workloadSpec, Capabilities: capabilities, DirectIO: directIO,
		InitialState: initialMicroVMState(request.Start), Volumes: toMicroVMVolumes(spec.Volumes),
	}
	if spec.LinkedSandboxId != nil {
		createRequest.LinkedPeerID = spec.LinkedSandboxId.String()
	}
	identityDigest, err := createRequest.IntentDigest()
	if err != nil {
		workload.ClearSecrets(createRequest.SecretEnv)
		return microvm.CreateRequest{}, err
	}
	createRequest.Identity = microvm.ArtifactIdentity{
		InstanceID: request.Assignment.SandboxID, AssignmentGeneration: int(request.Assignment.Generation),
		LifecycleGeneration: initialLifecycleGeneration, SpecificationGeneration: initialSpecificationGeneration,
		IntentDigest: identityDigest,
	}
	return createRequest, nil
}

func sourceImage(spec *apiclient.SandboxSpec) (string, []string, error) {
	switch {
	case spec.Image != nil:
		return spec.Image.Ref, slices.Clone(spec.Image.Entrypoint), nil
	case spec.Backup != nil:
		return spec.Backup.Ref, nil, nil
	default:
		return "", nil, errors.New("the sandbox source is not an image")
	}
}

func osUser(spec *apiclient.SandboxSpec) string {
	if spec.OsUser == nil {
		return ""
	}
	return *spec.OsUser
}

func sandboxName(spec *apiclient.SandboxSpec) string {
	if spec.Name == nil {
		return ""
	}
	return *spec.Name
}

func secretEnvironment(secrets *apiclient.SandboxSecrets) map[string]string {
	if secrets == nil {
		return nil
	}
	return maps.Clone(secrets.Env)
}

func runtimeLabels(spec *apiclient.SandboxSpec) map[string]string {
	labels := maps.Clone(spec.Labels)
	if labels == nil {
		labels = make(map[string]string)
	}
	if name := sandboxName(spec); name != "" {
		labels[sandboxNameLabel] = name
	}
	return labels
}

func unsignedPointer[Unsigned uint32 | uint64, Signed int | int64](value *Signed) *Unsigned {
	if value == nil {
		return nil
	}
	converted := Unsigned(*value)
	return &converted
}

func unsignedValue[Unsigned uint32 | uint64, Signed int | int64](value *Signed) *Unsigned {
	converted := Unsigned(0)
	if value != nil {
		converted = Unsigned(*value)
	}
	return &converted
}

func stringValue(value *string) *string {
	if value == nil {
		return new("")
	}
	return value
}

func toMicroVMNetworkSettings(policy apiclient.NetworkPolicy) microvm.NetworkSettings {
	return microvm.NetworkSettings{
		NetworkBlockAll: &policy.BlockAll, NetworkAllowList: stringValue(policy.AllowList),
		DomainAllowList:         stringValue(policy.DomainAllowList),
		EgressBandwidthBPS:      unsignedValue[uint64](policy.EgressBandwidthBps),
		IngressBandwidthBPS:     unsignedValue[uint64](policy.IngressBandwidthBps),
		NewConnectionsPerSecond: unsignedValue[uint32](policy.NewConnectionsPerSecond),
	}
}

func initialMicroVMState(start bool) microvm.InitialState {
	if start {
		return microvm.InitialStateRunning
	}
	return microvm.InitialStateStopped
}

func validateSandboxMode(mode apiclient.SandboxMode) error {
	switch mode {
	case apiclient.SandboxModeEphemeral, apiclient.SandboxModeStandard:
		return nil
	default:
		return fmt.Errorf("unsupported sandbox mode %q", mode)
	}
}

func sandboxRestartPolicy() *microvm.RestartPolicy {
	return &microvm.RestartPolicy{
		Backoff:     sandboxRestartBackoff,
		MaxBackoff:  sandboxRestartMaxBackoff,
		MaxAttempts: sandboxRestartMaxAttempts,
		StableAfter: sandboxRestartStableAfter,
	}
}

func splitDirectIO(values []apiclient.SandboxCapability) ([]apiclient.SandboxCapability, bool) {
	guestValues := slices.DeleteFunc(slices.Clone(values), func(value apiclient.SandboxCapability) bool {
		return value == workload.SandboxCapabilityDirectIO
	})
	return guestValues, len(guestValues) != len(values)
}

func toMicroVMCapabilities(values []apiclient.SandboxCapability) ([]guest.SandboxCapability, error) {
	capabilities := make([]guest.SandboxCapability, 0, len(values))
	for _, value := range values {
		capabilities = append(capabilities, guest.SandboxCapability(value))
	}
	return guest.NormalizeSandboxCapabilities(capabilities)
}

func toMicroVMRegistry(ctx context.Context, registry *apiclient.Registry) *microvm.Registry {
	if registry == nil {
		return nil
	}
	converted := &microvm.Registry{
		URL: registry.Url, Project: registry.Project,
		Authenticator: workload.RegistryAuthenticator(ctx, registry),
	}
	if registry.Username != nil {
		converted.Username = *registry.Username
	}
	if registry.Password != nil {
		converted.Password = *registry.Password
	}
	return converted
}

func toMicroVMRegistries(ctx context.Context, registries []apiclient.Registry) []microvm.Registry {
	result := make([]microvm.Registry, 0, len(registries))
	for index := range registries {
		result = append(result, *toMicroVMRegistry(ctx, &registries[index]))
	}
	return result
}

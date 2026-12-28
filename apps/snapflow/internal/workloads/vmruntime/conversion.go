// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package vmruntime

import (
	"bytes"
	"context"
	"encoding/json"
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
	workloadRestartBackoff     = 10 * time.Second
	workloadRestartMaxBackoff  = 5 * time.Minute
	workloadRestartStableAfter = 10 * time.Minute
)

func toMicroVMCreateRequest(request MaterializeRequest) (microvm.CreateRequest, error) {
	if request.Assignment.Generation == 0 {
		return microvm.CreateRequest{}, errors.New("assignment generation must be positive")
	}
	spec := request.Spec
	if err := validateWorkloadMode(spec.Mode); err != nil {
		return microvm.CreateRequest{}, err
	}
	guestValues, directIO := splitDirectIO(spec.Capabilities)
	capabilities, err := toMicroVMCapabilities(guestValues)
	if err != nil {
		return microvm.CreateRequest{}, err
	}
	secretEnv := maps.Clone(SecretEnvironment(request.Secrets))
	pod, err := toMicroVMPod(spec.Pod, request.Secrets)
	if err != nil {
		workload.ClearSecrets(secretEnv)
		return microvm.CreateRequest{}, err
	}
	resources := spec.Resources
	network := spec.Network
	createRequest := microvm.CreateRequest{
		ID: request.Assignment.WorkloadID, Pod: pod,
		CPUQuota: int64(resources.CpuQuota), CPUShare: ToCPUShare(resources.CpuShare), GPUQuota: int64(resources.GpuQuota),
		ScreenGPU:   resources.ScreenGpu != nil && *resources.ScreenGpu,
		MemoryQuota: int64(resources.MemoryQuota), StorageQuota: int64(resources.StorageQuota),
		SecretEnv:       secretEnv,
		Labels:          runtimeLabels(spec),
		NetworkBlockAll: &network.BlockAll, NetworkAllowList: network.AllowList,
		DomainAllowList:         network.DomainAllowList,
		EgressBandwidthBPS:      unsignedPointer[uint64](network.EgressBandwidthBps),
		IngressBandwidthBPS:     unsignedPointer[uint64](network.IngressBandwidthBps),
		NewConnectionsPerSecond: unsignedPointer[uint32](network.NewConnectionsPerSecond),
		TrafficExempt:           request.MachineCanary,
		ImagePullPolicy:         microvm.PullNever,
		RestartPolicy:           toMicroVMRestartPolicy(spec.Restart), Capabilities: capabilities, DirectIO: directIO,
		InitialState: initialMicroVMState(request.Start), Volumes: toMicroVMVolumes(spec.Volumes),
		UseTemplate: request.Kind == apiclient.WorkloadOwnerKindSandbox,
	}
	identityDigest, err := createRequest.IntentDigest()
	if err != nil {
		workload.ClearSecrets(createRequest.SecretEnv)
		return microvm.CreateRequest{}, err
	}
	createRequest.Identity = microvm.ArtifactIdentity{
		InstanceID: request.Assignment.WorkloadID, AssignmentGeneration: int(request.Assignment.Generation),
		LifecycleGeneration: initialLifecycleGeneration, SpecificationGeneration: initialSpecificationGeneration,
		IntentDigest: identityDigest,
	}
	return createRequest, nil
}

func ToCPUShare(share *apiclient.CpuShare) *microvm.CPUShare {
	if share == nil {
		return nil
	}
	return &microvm.CPUShare{Group: share.Group, GuaranteedMilliVCPUs: int64(share.GuaranteedMilliVcpus)}
}

func toMicroVMPod(pod *apiclient.WorkloadPod, secrets *apiclient.WorkloadSecrets) (microvm.PodSpec, error) {
	if pod == nil {
		return microvm.PodSpec{}, errors.New("the workload spec has no pod")
	}
	encoded, err := json.Marshal(pod)
	if err != nil {
		return microvm.PodSpec{}, fmt.Errorf("encode the workload pod: %w", err)
	}
	decoder := json.NewDecoder(bytes.NewReader(encoded))
	decoder.DisallowUnknownFields()
	var converted microvm.PodSpec
	if err := decoder.Decode(&converted); err != nil {
		return microvm.PodSpec{}, fmt.Errorf("convert the workload pod: %w", err)
	}
	for index := range converted.Containers {
		container := &converted.Containers[index]
		if container.SecretEnv != nil {
			continue
		}
		container.AllSecretEnv = true
		if secrets == nil || secrets.Managed {
			continue
		}
		if container.Env == nil {
			container.Env = make(map[string]string, len(secrets.Env))
		}
		maps.Copy(container.Env, secrets.Env)
	}
	return converted, nil
}

func toMicroVMRestartPolicy(restart apiclient.WorkloadRestart) *microvm.RestartPolicy {
	if restart.Policy == apiclient.ContainerRestartPolicyKindNever {
		return nil
	}
	return &microvm.RestartPolicy{
		Backoff:     workloadRestartBackoff,
		MaxBackoff:  workloadRestartMaxBackoff,
		MaxAttempts: workload.Optional(restart.MaxRetries),
		StableAfter: workloadRestartStableAfter,
	}
}

func workloadName(spec *apiclient.WorkloadSpec) string {
	return workload.Optional(spec.Name)
}

func SecretEnvironment(secrets *apiclient.WorkloadSecrets) map[string]string {
	if secrets == nil || !secrets.Managed {
		return nil
	}
	return secrets.Env
}

func runtimeLabels(spec *apiclient.WorkloadSpec) map[string]string {
	labels := maps.Clone(spec.Labels)
	if labels == nil {
		labels = make(map[string]string)
	}
	if name := workloadName(spec); name != "" {
		labels[workloadNameLabel] = name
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

func validateWorkloadMode(mode apiclient.WorkloadMode) error {
	switch mode {
	case apiclient.WorkloadModeEphemeral, apiclient.WorkloadModeStandard:
		return nil
	default:
		return fmt.Errorf("unsupported workload mode %q", mode)
	}
}

func splitDirectIO(values []apiclient.GuestCapability) ([]apiclient.GuestCapability, bool) {
	guestValues := slices.DeleteFunc(slices.Clone(values), func(value apiclient.GuestCapability) bool {
		return value == workload.WorkloadCapabilityDirectIO
	})
	return guestValues, len(guestValues) != len(values)
}

func toMicroVMCapabilities(values []apiclient.GuestCapability) ([]guest.Feature, error) {
	capabilities := make([]guest.Feature, 0, len(values))
	for _, value := range values {
		capabilities = append(capabilities, guest.Feature(value))
	}
	return guest.NormalizeFeatures(capabilities)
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

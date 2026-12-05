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

package instances

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/network"
)

func (m *Manager) UpdateNetworkSettings(ctx context.Context, instanceID string, settings microvm.NetworkSettings) error {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.updateNetworkSettingsLocked(ctx, instanceID, settings)
}

func (m *Manager) updateNetworkSettingsLocked(ctx context.Context, instanceID string, settings microvm.NetworkSettings) error {
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return microvm.Errorf(microvm.CodeNotFound, operationUpdateNetwork, "instance %s not found", instanceID)
		}
		return err
	}
	previous := metadata
	if settings.NetworkBlockAll != nil {
		metadata.RawRequest.NetworkBlockAll = settings.NetworkBlockAll
	}
	if settings.NetworkAllowList != nil {
		metadata.RawRequest.NetworkAllowList = settings.NetworkAllowList
	}
	if settings.EgressBandwidthBPS != nil {
		metadata.RawRequest.EgressBandwidthBPS = settings.EgressBandwidthBPS
	}
	if settings.DomainAllowList != nil {
		metadata.RawRequest.DomainAllowList = settings.DomainAllowList
	}
	if settings.IngressBandwidthBPS != nil {
		metadata.RawRequest.IngressBandwidthBPS = settings.IngressBandwidthBPS
	}
	if settings.NewConnectionsPerSecond != nil {
		metadata.RawRequest.NewConnectionsPerSecond = settings.NewConnectionsPerSecond
	}
	policy, err := instanceEgressPolicy(metadata)
	if err != nil {
		return microvm.Errorf(microvm.CodeInvalidRequest, operationUpdateNetwork, "%w", err)
	}
	if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(metadata, policy)); err != nil {
		return fmt.Errorf("apply instance egress policy: %w", err)
	}
	if err := m.writeInstance(metadata); err != nil {
		previousPolicy, policyErr := instanceEgressPolicy(previous)
		if policyErr == nil {
			policyErr = m.networks.ApplyEgressPolicy(context.WithoutCancel(ctx), instancePolicyBinding(previous, previousPolicy))
		}
		return errors.Join(err, annotate("restore previous instance egress policy", policyErr))
	}
	return nil
}

func instanceEgressPolicy(metadata instancestore.Record) (network.EgressPolicy, error) {
	request := metadata.RawRequest
	return network.NewEgressPolicy(network.PolicyRequest{
		BlockAll:                request.NetworkBlockAll,
		AllowList:               request.NetworkAllowList,
		DomainAllowList:         request.DomainAllowList,
		EgressBandwidthBPS:      request.EgressBandwidthBPS,
		IngressBandwidthBPS:     request.IngressBandwidthBPS,
		NewConnectionsPerSecond: request.NewConnectionsPerSecond,
		TrafficExempt:           request.TrafficExempt,
	})
}

func instancePolicyBinding(metadata instancestore.Record, policy network.EgressPolicy) network.PolicyBinding {
	binding := network.PolicyBinding{InstanceID: metadata.ID, Policy: policy}
	if allocation := metadata.Network; allocation != nil {
		binding.Namespace = allocation.Namespace
		binding.TransitInstance = allocation.TransitInstance
		binding.TransitMachine = allocation.TransitMachine
	}
	if metadata.LinkedPeer != nil && metadata.LinkedPeer.TransitAddress != "" {
		binding.PeerTransits = []string{metadata.LinkedPeer.TransitAddress}
	}
	return binding
}

func (m *Manager) RuntimeUsageSample(ctx context.Context, instanceID string) (microvm.UsageSample, error) {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return microvm.UsageSample{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return microvm.UsageSample{}, microvm.Errorf(
				microvm.CodeNotFound,
				operationSampleUsage,
				"instance %s not found",
				instanceID,
			)
		}
		return microvm.UsageSample{}, err
	}
	sampledAt := time.Now().UTC()
	if err := m.observeNetworkMeter(ctx, &metadata); err != nil {
		return microvm.UsageSample{}, err
	}
	metadata.UsageSequence++
	if metadata.State == microvm.StateStarted && m.launcher.VM(vmSpec(metadata)).Running(ctx) {
		observeRunning(&metadata.RunningMeter, sampledAt)
	}
	if err := m.writeInstance(metadata); err != nil {
		return microvm.UsageSample{}, fmt.Errorf("persist instance usage sequence: %w", err)
	}
	return microvm.UsageSample{
		Sequence:             metadata.UsageSequence,
		InternetEgressBytes:  metadata.NetworkMeter.Totals.InternetEgressBytes,
		InternetIngressBytes: metadata.NetworkMeter.Totals.InternetIngressBytes,
		MachineEgressBytes:   metadata.NetworkMeter.Totals.MachineEgressBytes,
		MachineIngressBytes:  metadata.NetworkMeter.Totals.MachineIngressBytes,
		TapEgressBytes:       metadata.NetworkMeter.Totals.TapEgressBytes,
		TapIngressBytes:      metadata.NetworkMeter.Totals.TapIngressBytes,
		SampledAt:            sampledAt,
		GenerationID:         metadata.GenerationID,
		AssignmentGeneration: metadata.Identity.AssignmentGeneration,
		State:                metadata.State.String(),
		RunningMillis:        runningMillis(metadata.RunningMeter),
		CPUVCPUs:             metadata.CPUQuota,
		MemoryGiB:            metadata.MemoryQuota,
		StorageGiB:           metadata.StorageQuota + metadata.AdditionalDiskQuota,
		GPUCount:             metadata.GPUQuota,
	}, nil
}

func (m *Manager) attachInstanceNetwork(ctx context.Context, metadata *instancestore.Record) (bool, error) {
	if !instanceNetworkEnabled(*metadata) || instanceHasNetwork(*metadata) {
		return false, nil
	}
	policy, err := instanceEgressPolicy(*metadata)
	if err != nil {
		return false, microvm.Errorf(microvm.CodeInvalidRequest, operationAttachNetwork, "%w", err)
	}
	allocation, err := m.networks.Allocate(ctx, metadata.ID)
	if err != nil {
		return false, fmt.Errorf("allocate instance network: %w", err)
	}
	applyNetworkAllocation(metadata, allocation)
	if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(*metadata, policy)); err != nil {
		releaseErr := m.networks.Release(context.WithoutCancel(ctx), metadata.ID, allocation)
		clearNetworkIdentity(metadata)
		return false, errors.Join(fmt.Errorf("apply instance egress policy: %w", err), annotate("release instance network", releaseErr))
	}
	if err := m.refreshLinkedPeerTransit(ctx, *metadata); err != nil {
		releaseErr := m.networks.Release(context.WithoutCancel(ctx), metadata.ID, allocation)
		clearNetworkIdentity(metadata)
		return false, errors.Join(fmt.Errorf("re-address the linked peer: %w", err), annotate("release instance network", releaseErr))
	}
	return true, nil
}

func (m *Manager) observeNetworkMeter(ctx context.Context, metadata *instancestore.Record) error {
	reading, err := m.networks.ReadMeter(ctx, (*network.Allocation)(metadata.Network))
	if err != nil {
		return fmt.Errorf("read instance network meter: %w", err)
	}
	if !reading.Available {
		return nil
	}
	if err := metadata.NetworkMeter.Observe(instancestore.NetworkCounters{
		InternetEgressBytes:  reading.InternetEgressBytes,
		InternetIngressBytes: reading.InternetIngressBytes,
		MachineEgressBytes:   reading.MachineEgressBytes,
		MachineIngressBytes:  reading.MachineIngressBytes,
		TapEgressBytes:       reading.TapEgressBytes,
		TapIngressBytes:      reading.TapIngressBytes,
	}); err != nil {
		return fmt.Errorf("accumulate instance network meter: %w", err)
	}
	return nil
}

func (m *Manager) releaseMeteredNetwork(ctx context.Context, metadata *instancestore.Record) error {
	meterErr := m.observeNetworkMeter(ctx, metadata)
	if meterErr != nil {
		slog.WarnContext(ctx, "could not take the final network meter sample before release", "instance_id", metadata.ID, "error", meterErr)
	}
	if err := m.releaseNetwork(ctx, *metadata); err != nil {
		return err
	}
	metadata.NetworkMeter.ReleaseDevice()
	return nil
}

func (m *Manager) releaseNetwork(ctx context.Context, metadata instancestore.Record) error {
	m.captureReleasedConnections(ctx, metadata)
	policyErr := m.networks.RemoveEgressPolicy(ctx, metadata.ID)
	if metadata.Network == nil {
		return policyErr
	}
	releaseErr := m.networks.Release(ctx, metadata.ID, (*network.Allocation)(metadata.Network))
	return errors.Join(policyErr, releaseErr)
}

func instanceHasNetwork(metadata instancestore.Record) bool {
	return metadata.Network != nil
}

func instanceNetworkEnabled(metadata instancestore.Record) bool {
	return metadata.NetworkEnabled || instanceHasNetwork(metadata)
}

func applyNetworkAllocation(metadata *instancestore.Record, allocation *network.Allocation) {
	metadata.NetworkEnabled = allocation != nil
	metadata.Network = (*instancestore.NetworkAllocation)(allocation)
}

func clearNetworkIdentity(metadata *instancestore.Record) {
	metadata.Network = nil
}

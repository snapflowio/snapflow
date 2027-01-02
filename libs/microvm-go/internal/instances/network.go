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
	"os"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
)

func (m *Manager) UpdateNetwork(ctx context.Context, instanceID string, settings microvm.NetworkSettings) error {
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
	return binding
}

func (m *Manager) Usage(ctx context.Context, instanceID string) (microvm.UsageSample, error) {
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
	metadata.UsageMeter.Sequence++
	if metadata.State == microvm.StateStarted && m.launcher.VM(records.VMSpec(metadata)).Running(ctx) {
		records.ObserveRunning(&metadata.UsageMeter.Running, sampledAt)
	}
	if err := m.writeInstance(metadata); err != nil {
		return microvm.UsageSample{}, fmt.Errorf("persist instance usage sequence: %w", err)
	}
	return microvm.UsageSample{
		Sequence:             metadata.UsageMeter.Sequence,
		InternetEgressBytes:  metadata.UsageMeter.Network.Totals.InternetEgressBytes,
		InternetIngressBytes: metadata.UsageMeter.Network.Totals.InternetIngressBytes,
		MachineEgressBytes:   metadata.UsageMeter.Network.Totals.MachineEgressBytes,
		MachineIngressBytes:  metadata.UsageMeter.Network.Totals.MachineIngressBytes,
		PeerBytes:            metadata.UsageMeter.Network.Totals.PeerBytes,
		TapEgressBytes:       metadata.UsageMeter.Network.Totals.TapEgressBytes,
		TapIngressBytes:      metadata.UsageMeter.Network.Totals.TapIngressBytes,
		SampledAt:            sampledAt,
		GenerationID:         metadata.UsageMeter.GenerationID,
		AssignmentGeneration: metadata.Identity.AssignmentGeneration,
		State:                metadata.State.String(),
		RunningMillis:        records.RunningMillis(metadata.UsageMeter.Running),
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
	return true, nil
}

func (m *Manager) observeNetworkMeter(ctx context.Context, metadata *instancestore.Record) error {
	reading, err := m.networks.ReadMeter(ctx, (*addressing.Allocation)(metadata.Network))
	if err != nil {
		return fmt.Errorf("read instance network meter: %w", err)
	}
	if !reading.Available {
		return nil
	}
	if err := metadata.UsageMeter.Network.Observe(instancestore.NetworkCounters{
		InternetEgressBytes:  reading.InternetEgressBytes,
		InternetIngressBytes: reading.InternetIngressBytes,
		MachineEgressBytes:   reading.MachineEgressBytes,
		MachineIngressBytes:  reading.MachineIngressBytes,
		PeerBytes:            reading.PeerBytes,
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
		m.logger.WarnContext(ctx, "could not take the final network meter sample before release", "instance_id", metadata.ID, "error", meterErr)
	}
	if err := m.releaseNetwork(ctx, *metadata); err != nil {
		return err
	}
	metadata.UsageMeter.Network.ReleaseDevice()
	return nil
}

func (m *Manager) releaseNetwork(ctx context.Context, metadata instancestore.Record) error {
	m.captureReleasedConnections(ctx, metadata)
	m.networks.RemoveEgressPolicy(ctx, metadata.ID)
	return m.networks.Release(ctx, metadata.ID, (*addressing.Allocation)(metadata.Network))
}

func instanceHasNetwork(metadata instancestore.Record) bool {
	return metadata.Network != nil
}

func instanceNetworkEnabled(metadata instancestore.Record) bool {
	return metadata.NetworkEnabled || instanceHasNetwork(metadata)
}

func applyNetworkAllocation(metadata *instancestore.Record, allocation *addressing.Allocation) {
	metadata.NetworkEnabled = allocation != nil
	metadata.Network = (*instancestore.NetworkAllocation)(allocation)
}

func clearNetworkIdentity(metadata *instancestore.Record) {
	metadata.Network = nil
}

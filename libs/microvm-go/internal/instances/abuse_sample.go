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
	"net/netip"
	"os"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/network"
)

func (m *Manager) SetTrafficPolicy(ctx context.Context, policy microvm.TrafficPolicy) error {
	return m.networks.SetTrafficPolicy(ctx, policy)
}

func (m *Manager) SetPublicAddresses(ctx context.Context, addresses []netip.Addr) error {
	m.images.DenyRegistryAddresses(addresses)
	return m.networks.SetPublicAddresses(ctx, addresses)
}

func (m *Manager) AbuseSample(ctx context.Context, instanceID string) (microvm.AbuseSample, error) {
	guard, err := m.lifecycle.ReadLock(ctx, instanceID)
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return microvm.AbuseSample{}, microvm.Errorf(
				microvm.CodeNotFound,
				operationSampleAbuse,
				"instance %s not found",
				instanceID,
			)
		}
		return microvm.AbuseSample{}, err
	}
	sample := microvm.AbuseSample{SampledAt: time.Now().UTC(), VCPUs: metadata.CPUQuota}
	reading, err := m.networks.ReadGuard(ctx, (*network.Allocation)(metadata.Network))
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("read instance network guard: %w", err)
	}
	sample.Guard = reading
	meter, err := m.networks.ReadMeter(ctx, (*network.Allocation)(metadata.Network))
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("read instance network meter: %w", err)
	}
	sample.InternetEgressBytes = meter.InternetEgressBytes
	sample.InternetIngressBytes = meter.InternetIngressBytes
	sample.MachineIngressBytes = meter.MachineIngressBytes
	if metadata.State != microvm.StateStarted || metadata.PID <= 0 || !m.launcher.VM(vmSpec(metadata)).Running(ctx) {
		return sample, nil
	}
	usage, err := jail.CPUUsageMicros(metadata.PID)
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("read instance CPU usage: %w", err)
	}
	sample.CPUUsageMicros = usage
	sample.Running = true
	return sample, nil
}

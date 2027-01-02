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

package access

import (
	"context"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
)

func (a *Access) AbuseSample(ctx context.Context, instanceID string) (microvm.AbuseSample, error) {
	guard, err := a.lifecycle.ReadLock(ctx, instanceID)
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := a.read(instanceID, operationSampleAbuse)
	if err != nil {
		return microvm.AbuseSample{}, err
	}
	sample := microvm.AbuseSample{SampledAt: time.Now().UTC(), VCPUs: metadata.CPUQuota}
	reading, err := a.networks.ReadGuard(ctx, (*addressing.Allocation)(metadata.Network))
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("read instance network guard: %w", err)
	}
	sample.Guard = reading
	meter, err := a.networks.ReadMeter(ctx, (*addressing.Allocation)(metadata.Network))
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("read instance network meter: %w", err)
	}
	sample.InternetEgressBytes = meter.InternetEgressBytes
	sample.InternetIngressBytes = meter.InternetIngressBytes
	sample.MachineIngressBytes = meter.MachineIngressBytes
	instanceVM := a.launcher.VM(records.VMSpec(metadata))
	process := instanceVM.Process(ctx)
	if metadata.State != microvm.StateStarted || metadata.PID <= 0 || !process.Running() {
		return sample, nil
	}
	if err := microvm.RequireFeature(a.features.CPUAccounting, operationSampleAbuse, "microVM CPU accounting"); err != nil {
		return microvm.AbuseSample{}, err
	}
	usage, err := instanceVM.CPUUsageMicros(ctx, process)
	if err != nil {
		return microvm.AbuseSample{}, fmt.Errorf("read instance CPU usage: %w", err)
	}
	sample.CPUUsageMicros = usage
	sample.Running = true
	return sample, nil
}

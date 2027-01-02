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

package vm

import (
	"context"
	"io"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

const podStatusQueryTimeout = 2 * time.Second

func (v *VM) workloadClient() (*controlclient.Client, error) {
	return controlclient.NewClient(v.spec.VsockSocket, v.spec.ControlAuthToken)
}

func (v *VM) gpuReleaseTimeout() time.Duration {
	if v.spec.Request.GPUQuota == 0 {
		return 0
	}
	return guest.GPUReleaseTimeout
}

func (v *VM) DrainWorkload(ctx context.Context, request guest.WorkloadStopRequest) (guest.Termination, error) {
	client, err := v.workloadClient()
	if err != nil {
		return guest.Termination{}, err
	}
	defer client.Close()
	grace := time.Duration(request.GraceSeconds) * time.Second
	drainCtx, cancel := context.WithTimeout(ctx, grace+v.gpuReleaseTimeout()+guest.WorkloadDrainResponseMargin)
	defer cancel()
	return client.StopWorkload(drainCtx, request)
}

func (v *VM) KillWorkload(ctx context.Context) error {
	client, err := v.workloadClient()
	if err != nil {
		return err
	}
	defer client.Close()
	killCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), guest.WorkloadForceKillTimeout+v.gpuReleaseTimeout())
	defer cancel()
	return client.KillWorkload(killCtx)
}

func (v *VM) PodStatus(ctx context.Context) (guest.PodStatus, error) {
	client, err := v.workloadClient()
	if err != nil {
		return guest.PodStatus{}, err
	}
	defer client.Close()
	queryCtx, cancel := context.WithTimeout(ctx, podStatusQueryTimeout)
	defer cancel()
	return client.PodStatus(queryCtx, v.spec.Request.Pod.ContainerNames())
}

func (v *VM) PodStats(ctx context.Context) (guest.PodStats, error) {
	client, err := v.workloadClient()
	if err != nil {
		return guest.PodStats{}, err
	}
	defer client.Close()
	queryCtx, cancel := context.WithTimeout(ctx, podStatusQueryTimeout)
	defer cancel()
	return client.PodStats(queryCtx, v.spec.Request.Pod.ContainerNames())
}

func (v *VM) RestartContainer(ctx context.Context, name string) error {
	client, err := v.workloadClient()
	if err != nil {
		return err
	}
	defer client.Close()
	return client.RestartContainer(ctx, name)
}

func (v *VM) Exec(ctx context.Context, request protocol.ExecRequest, streams microvm.ExecStreams) (microvm.ExecResult, error) {
	client, err := v.workloadClient()
	if err != nil {
		return microvm.ExecResult{}, err
	}
	defer client.Close()
	streamCtx, cancel := context.WithTimeout(ctx, request.Timeout+guest.WorkloadDrainResponseMargin)
	defer cancel()
	return client.Exec(streamCtx, request, streams)
}

func (v *VM) ArchiveVolume(ctx context.Context, request protocol.VolumeRequest, sink io.Writer) error {
	client, err := v.workloadClient()
	if err != nil {
		return err
	}
	defer client.Close()
	return client.ArchiveVolume(ctx, request, sink)
}

func (v *VM) ExtractVolume(ctx context.Context, request protocol.VolumeRequest, source microvm.StreamSource) error {
	client, err := v.workloadClient()
	if err != nil {
		return err
	}
	defer client.Close()
	return client.ExtractVolume(ctx, request, source)
}

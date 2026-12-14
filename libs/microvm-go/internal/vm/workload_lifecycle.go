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
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
)

const workloadReadinessQueryTimeout = 2 * time.Second

func (v *VM) workloadClient() (*guestcontrol.Client, error) {
	return guestcontrol.NewClient(v.spec.VsockSocket, v.spec.ControlAuthToken)
}

func (v *VM) DrainWorkload(ctx context.Context, request guest.WorkloadStopRequest) (guest.Termination, error) {
	client, err := v.workloadClient()
	if err != nil {
		return guest.Termination{}, err
	}
	defer client.Close()
	grace := time.Duration(request.GraceSeconds) * time.Second
	drainCtx, cancel := context.WithTimeout(ctx, grace+guest.WorkloadDrainResponseMargin)
	defer cancel()
	return client.StopWorkload(drainCtx, request)
}

func (v *VM) KillWorkload(ctx context.Context) error {
	client, err := v.workloadClient()
	if err != nil {
		return err
	}
	defer client.Close()
	killCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), guest.WorkloadForceKillTimeout)
	defer cancel()
	return client.KillWorkload(killCtx)
}

func (v *VM) WorkloadReadiness(ctx context.Context) (guest.WorkloadReadinessStatus, error) {
	client, err := v.workloadClient()
	if err != nil {
		return guest.WorkloadReadinessStatus{}, err
	}
	defer client.Close()
	queryCtx, cancel := context.WithTimeout(ctx, workloadReadinessQueryTimeout)
	defer cancel()
	return client.WorkloadReadiness(queryCtx)
}

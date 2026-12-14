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
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/cloudhypervisor"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const workloadReadinessTimeout = 30 * time.Second

type workloadControl interface {
	guestLiveness
	WorkloadReady(ctx context.Context) error
}

type RestoredGuestTimings struct {
	ServicesReadyAt time.Time
	WorkloadReadyAt time.Time
}

func RestoreInitialization(spec Spec, startOptions microvm.StartRequest) (*microvm.WorkloadInitialization, error) {
	if spec.TemplateKey == "" || spec.WorkloadInitialized {
		return nil, nil
	}
	if startOptions.Initialization == nil {
		return nil, errors.New("template restore requires workload initialization")
	}
	return startOptions.Initialization, nil
}

func workloadRequest(spec Spec, initialization *microvm.WorkloadInitialization) (*guestcontrol.InitializeWorkloadRequest, error) {
	if initialization == nil {
		return nil, nil
	}
	if initialization.InstanceID != spec.ID || initialization.GenerationID != spec.GenerationID {
		return nil, errors.New("workload initialization identity does not match runtime metadata")
	}
	return &guestcontrol.InitializeWorkloadRequest{
		InstanceID:   initialization.InstanceID,
		GenerationID: initialization.GenerationID,
		OSUser:       initialization.OSUser,
		Env:          initialization.Env,
		SecretEnv:    initialization.SecretEnv,
		Entrypoint:   initialization.Entrypoint,
		Workload:     initialization.Workload,
		StopSignal:   initialization.StopSignal,
	}, nil
}

func RestoreReachedWorkload(err error) bool {
	if err == nil {
		return true
	}
	if errors.Is(err, vmsocket.ErrHandshakeClosed) || errors.Is(err, vmsocket.ErrHandshakeTimeout) {
		return false
	}
	var problem *guest.ControlProblem
	if errors.As(err, &problem) {
		return problem.Details != nil && slices.Contains([]string{guestcontrol.RestoreStepWorkload, guestcontrol.RestoreStepSession}, problem.Details.Step)
	}
	return true
}

func (v *VM) CompleteRestore(ctx context.Context, process cloudhypervisor.Process, client workloadControl) (RestoredGuestTimings, error) {
	timings := RestoredGuestTimings{}
	if err := v.WaitForServices(ctx, process, client); err != nil {
		return timings, err
	}
	timings.ServicesReadyAt = time.Now()
	if err := v.WaitForWorkload(ctx, process, client); err != nil {
		return timings, err
	}
	timings.WorkloadReadyAt = time.Now()
	return timings, nil
}

func (v *VM) WaitForWorkload(ctx context.Context, process cloudhypervisor.Process, client workloadControl) error {
	if v.spec.TemplateSeed {
		return nil
	}
	readinessCtx, cancel := context.WithTimeout(ctx, workloadReadinessTimeout)
	defer cancel()

	if err := process.RetryWhileRunning(
		readinessCtx,
		func() error { return client.WorkloadReady(readinessCtx) },
		retryableGuestError,
	); err != nil {
		return fmt.Errorf("wait for workload readiness: %w", err)
	}
	return nil
}

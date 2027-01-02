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
	"crypto/rand"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

type GuestVolumeHook func(ctx context.Context, client *controlclient.Client) error

func (v *VM) QuiesceForSnapshot(ctx context.Context, quiesceRoot, quiesceVolumes GuestVolumeHook) error {
	client, err := controlclient.NewClient(v.spec.VsockSocket, v.spec.ControlAuthToken)
	if err != nil {
		return err
	}
	defer client.Close()
	if err := quiesceRoot(ctx, client); err != nil {
		quiesceErr := fmt.Errorf("quiesce instance identity before snapshot: %w", err)
		if resumeErr := client.ResumeAfterFork(context.WithoutCancel(ctx)); resumeErr != nil {
			return errors.Join(quiesceErr, fmt.Errorf("resume instance identity after root quiesce failure: %w", resumeErr))
		}
		return quiesceErr
	}
	if quiesceVolumes == nil {
		return nil
	}
	if err := quiesceVolumes(ctx, client); err != nil {
		quiesceErr := fmt.Errorf("quiesce guest volumes before snapshot: %w", err)
		if resumeErr := client.ResumeAfterFork(context.WithoutCancel(ctx)); resumeErr != nil {
			return errors.Join(quiesceErr, fmt.Errorf("resume instance identity after volume quiesce failure: %w", resumeErr))
		}
		return quiesceErr
	}
	return nil
}

func (v *VM) ResumeAfterSnapshot(ctx context.Context, thawVolumes GuestVolumeHook) error {
	client, err := controlclient.NewClient(v.spec.VsockSocket, v.spec.ControlAuthToken)
	if err != nil {
		return err
	}
	defer client.Close()
	if err := retryVsockHandshake(ctx, v.Process(ctx), client.ResumeAfterFork); err != nil {
		return fmt.Errorf("resume instance identity after snapshot: %w", err)
	}
	if thawVolumes == nil {
		return nil
	}
	return thawVolumes(ctx, client)
}

func (v *VM) RestoreGuest(
	ctx context.Context,
	process vmm.Process,
	initialization *microvm.WorkloadInitialization,
) (*controlclient.Client, error) {
	authToken := v.spec.RestoreControlAuthToken
	if authToken == "" {
		authToken = v.spec.ControlAuthToken
	}
	client, err := controlclient.NewClient(v.spec.VsockSocket, authToken)
	if err != nil {
		return nil, err
	}
	defer client.Close()
	randomSeed := make([]byte, protocol.RandomSeedBytes)
	if _, err := rand.Read(randomSeed); err != nil {
		return nil, fmt.Errorf("generate guest random seed: %w", err)
	}
	identity := protocol.RestoredIdentity{
		InstanceID:         v.spec.ID,
		GenerationID:       v.spec.GenerationID,
		GuestServiceTokens: v.spec.GuestServiceTokens,
		AuthToken:          v.spec.ControlAuthToken,
		Hostname:           vmspec.Hostname(v.spec.ID),
		MachineID:          vmspec.MachineID(v.spec.ID),
		MachineUnixNano:    time.Now().UnixNano(),
		RandomSeed:         randomSeed,
	}
	workload, err := workloadRequest(v.spec, initialization)
	if err != nil {
		return nil, err
	}
	rotated, err := controlclient.NewClient(v.spec.VsockSocket, identity.AuthToken)
	if err != nil {
		return nil, err
	}
	defer rotated.Close()
	var restored *controlclient.Client
	mayHaveRotated := false
	if err := retryVsockHandshake(ctx, process, func(requestCtx context.Context) error {
		var restoreErr error
		if mayHaveRotated {
			restored, restoreErr = rotated.Restore(requestCtx, identity, workload)
			if !controlCredentialRejected(restoreErr) {
				return restoreErr
			}
		}
		restored, restoreErr = client.Restore(requestCtx, identity, workload)
		mayHaveRotated = mayHaveRotated || (authToken != identity.AuthToken && vmsocket.RequestTimedOut(restoreErr))
		return restoreErr
	}); err != nil {
		return nil, fmt.Errorf("restore guest: %w", err)
	}
	return restored, nil
}

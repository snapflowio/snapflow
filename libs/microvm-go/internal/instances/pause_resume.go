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
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instances/transition"
)

const (
	operationPauseVolumes  = "pause"
	operationResumeVolumes = "resume"
)

func (m *Manager) Pause(ctx context.Context, instanceID string) error {
	if err := microvm.RequireFeature(m.features.Pause, operationPause, "pausing a running microVM"); err != nil {
		return err
	}
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.pauseLocked(ctx, instanceID)
}

func (m *Manager) pauseLocked(ctx context.Context, instanceID string) error {
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionPause, metadata.State); err != nil {
		return err
	}
	if metadata.State == microvm.StatePaused {
		return nil
	}
	instance := m.launcher.VM(records.VMSpec(metadata))
	if !instance.Running(ctx) {
		return microvm.Errorf(microvm.CodeInvalidState, operationPause, "instance must be running before it can be paused")
	}
	m.volumes.FlushBestEffort(ctx, m.volumeInstance(metadata), metadata.State, operationPauseVolumes)
	if err := instance.Pause(ctx); err != nil {
		m.volumes.ThawBestEffort(context.WithoutCancel(ctx), m.volumeInstance(metadata), operationPauseVolumes)
		return fmt.Errorf("pause instance vCPUs: %w", err)
	}
	if err := m.PersistState(&metadata, microvm.StatePaused); err != nil {
		resumeErr := instance.Resume(context.WithoutCancel(ctx))
		if resumeErr == nil {
			m.volumes.ThawBestEffort(context.WithoutCancel(ctx), m.volumeInstance(metadata), operationPauseVolumes)
		}
		return errors.Join(
			fmt.Errorf("persist paused instance state: %w", err),
			annotate("resume instance after pause persistence failure", resumeErr),
		)
	}
	return nil
}

func (m *Manager) Resume(ctx context.Context, instanceID string) error {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	return m.resumeLocked(ctx, instanceID)
}

func (m *Manager) resumeLocked(ctx context.Context, instanceID string) error {
	metadata, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	if err := transition.ValidateRequestedTransition(transition.TransitionResume, metadata.State); err != nil {
		return err
	}
	if liveSnapshotSource(metadata) {
		return m.resumeSnapshotSource(ctx, &metadata)
	}
	switch metadata.State {
	case microvm.StateStarted:
		return nil
	case microvm.StateStandby:
		return m.restoreOrColdBootLocked(ctx, instanceID, microvm.StartRequest{})
	case microvm.StatePaused:
	default:
		return microvm.Errorf(
			microvm.CodeInvalidState,
			operationResume,
			"instance must be paused or in standby before it can be resumed",
		)
	}
	instance := m.launcher.VM(records.VMSpec(metadata))
	if err := instance.Resume(ctx); err != nil {
		return err
	}
	if err := instance.WaitForGuest(ctx); err != nil {
		pauseErr := instance.Pause(context.WithoutCancel(ctx))
		return errors.Join(
			fmt.Errorf("wait for resumed guest readiness: %w", err),
			annotate("pause instance after resume readiness failure", pauseErr),
		)
	}
	now := time.Now().UTC()
	metadata.StartedAt = &now
	metadata.StoppedAt = nil
	if err := m.PersistState(&metadata, microvm.StateStarted); err != nil {
		pauseErr := instance.Pause(context.WithoutCancel(ctx))
		return errors.Join(
			fmt.Errorf("persist resumed instance state: %w", err),
			annotate("pause instance after state persistence failure", pauseErr),
		)
	}
	m.volumes.ThawBestEffort(ctx, m.volumeInstance(metadata), operationResumeVolumes)
	return nil
}

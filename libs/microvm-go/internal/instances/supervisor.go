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
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const (
	supervisionInterval        = 2 * time.Second
	networkMaintenanceInterval = time.Minute
)

func (m *Manager) Run(ctx context.Context) error {
	var inFlight sync.WaitGroup
	defer m.background.Wait()
	defer inFlight.Wait()
	inFlight.Go(func() { m.admission.Supervise(ctx) })
	inFlight.Go(func() { m.launcher.SuperviseCores(ctx) })
	inFlight.Go(func() { m.maintainNetworks(ctx) })
	inFlight.Go(func() { m.networks.Run(ctx) })
	inFlight.Go(func() { m.launcher.SuperviseConsoleLogs(ctx, m.listInstanceIDs) })
	inFlight.Go(func() { m.templates.VerifyStored(ctx) })
	inFlight.Go(func() { m.templates.ScheduleSeeds(ctx) })
	inFlight.Go(func() { m.templates.SuperviseCollection(ctx) })
	inFlight.Go(func() { m.templates.SuperviseDiskPressure(ctx) })
	inFlight.Go(func() { m.builds.Run(ctx) })
	inFlight.Go(func() { m.gpuAllocator.SuperviseCleaning(ctx, m.logger, m.cleanGPU) })
	ticker := time.NewTicker(supervisionInterval)
	defer ticker.Stop()
	for {
		m.superviseAll(ctx, &inFlight)
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (m *Manager) Shutdown(ctx context.Context) error {
	released := make(chan struct{})
	go func() {
		defer close(released)
		m.networks.WaitReleased()
	}()
	select {
	case <-released:
		return nil
	case <-ctx.Done():
		return fmt.Errorf("wait for released instance networks: %w", context.Cause(ctx))
	}
}

func (m *Manager) superviseAll(ctx context.Context, inFlight *sync.WaitGroup) {
	listing, err := instancestore.List(m.paths)
	if err != nil {
		m.logger.WarnContext(ctx, "failed to list instances for supervision", "error", err)
		return
	}
	for _, instance := range listing.Instances {
		if !supervisionEligible(instance) || !m.beginSupervision(instance.ID) {
			continue
		}
		inFlight.Go(func() {
			defer m.endSupervision(instance.ID)
			if err := m.superviseInstance(ctx, instance.ID); err != nil && !errors.Is(err, context.Canceled) {
				m.logger.WarnContext(ctx, "instance supervision failed", "instance_id", instance.ID, "error", err)
			}
		})
	}
}

func supervisionEligible(metadata instancestore.Record) bool {
	if records.VMKind(metadata).Internal() {
		return false
	}
	if metadata.State == microvm.StateStarted || metadata.State == microvm.StatePaused {
		return true
	}
	return metadata.RestartPolicy != nil &&
		metadata.RestartStatus.BlockedReason != microvm.RestartBlockedManualStop &&
		(metadata.State == microvm.StateStopped || metadata.State == microvm.StateError)
}

func (m *Manager) beginSupervision(id string) bool {
	m.supervisionMu.Lock()
	defer m.supervisionMu.Unlock()
	if _, exists := m.supervising[id]; exists {
		return false
	}
	m.supervising[id] = struct{}{}
	return true
}

func (m *Manager) endSupervision(id string) {
	m.supervisionMu.Lock()
	delete(m.supervising, id)
	m.supervisionMu.Unlock()
}

func (m *Manager) superviseInstance(ctx context.Context, id string) error {
	guard, err := m.lifecycle.Lock(ctx, id)
	if err != nil {
		return fmt.Errorf("acquire supervision lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := m.readInstance(id)
	if err != nil {
		return err
	}
	if !supervisionEligible(metadata) {
		return nil
	}
	if (metadata.State == microvm.StateStarted || metadata.State == microvm.StatePaused) && !m.launcher.VM(records.VMSpec(metadata)).Running(ctx) {
		if err := m.recordUnexpectedExit(ctx, &metadata); err != nil {
			return err
		}
	}
	if liveSnapshotSource(metadata) {
		return m.resumeSnapshotSource(ctx, &metadata)
	}
	if metadata.State == microvm.StatePaused {
		return nil
	}
	if metadata.State == microvm.StateStarted {
		return m.superviseStarted(ctx, &metadata)
	}
	if metadata.RestartPolicy == nil || metadata.RestartStatus.BlockedReason == microvm.RestartBlockedManualStop {
		return nil
	}
	return m.restartInstanceLocked(ctx, &metadata)
}

func (m *Manager) superviseStarted(ctx context.Context, metadata *instancestore.Record) error {
	lost, gpuErr := m.gpuLost(ctx, metadata)
	if lost && gpuErr == nil {
		return m.restartInstanceLocked(ctx, metadata)
	}
	if lost {
		return gpuErr
	}
	return errors.Join(gpuErr, m.superviseGuest(ctx, metadata))
}

func (m *Manager) superviseGuest(ctx context.Context, metadata *instancestore.Record) error {
	unresponsive, err := m.guestUnresponsive(ctx, metadata)
	if err != nil {
		return err
	}
	if unresponsive {
		return m.restartInstanceLocked(ctx, metadata)
	}
	return m.superviseRunning(ctx, metadata)
}

func (m *Manager) superviseRunning(ctx context.Context, metadata *instancestore.Record) error {
	changed := m.refreshPodStatus(ctx, metadata)
	if restartStatusIsStable(*metadata, time.Now().UTC()) {
		metadata.RestartStatus = microvm.RestartStatus{}
		changed = true
	}
	if !changed {
		return nil
	}
	if err := m.writeInstance(*metadata); err != nil {
		return err
	}
	m.signalStatusChange()
	return nil
}

func restartStatusIsStable(metadata instancestore.Record, now time.Time) bool {
	if metadata.RestartPolicy == nil || metadata.StartedAt == nil || metadata.RestartStatus.Attempts == 0 {
		return false
	}
	stableSince := metadata.StartedAt.UTC()
	if metadata.RestartStatus.LastAttemptAt != nil && metadata.RestartStatus.LastAttemptAt.After(stableSince) {
		stableSince = metadata.RestartStatus.LastAttemptAt.UTC()
	}
	return !now.Before(stableSince.Add(metadata.RestartPolicy.StableAfter))
}

func (m *Manager) restartInstanceLocked(ctx context.Context, metadata *instancestore.Record) error {
	if metadata.RestartStatus.BlockedReason != "" || !metadata.RestartPolicy.ShouldRestart(metadata.Termination) {
		return nil
	}
	now := time.Now().UTC()
	previous := metadata.RestartStatus
	status, shouldRestart := metadata.RestartPolicy.PrepareAttempt(previous, now)
	metadata.RestartStatus = status
	if status.BlockedReason == microvm.RestartBlockedMaxAttemptsExceeded {
		return m.enterCrashLoop(metadata, microvm.StateStopped, nil)
	}
	var secretEnv map[string]string
	if shouldRestart && metadata.RequiresSecretEnv && m.restartSecrets != nil {
		var err error
		if secretEnv, err = m.restartSecrets(ctx, metadata.ID); err != nil {
			metadata.RestartStatus = metadata.RestartPolicy.Schedule(previous, now)
			return errors.Join(fmt.Errorf("fetch the secrets for an instance restart: %w", err), m.writeInstance(*metadata))
		}
		defer clear(secretEnv)
	}
	if err := m.writeInstance(*metadata); err != nil {
		return err
	}
	if !shouldRestart {
		return nil
	}
	if err := m.startLocked(ctx, metadata.ID, microvm.StartRequest{SecretEnv: secretEnv}); err != nil {
		return errors.Join(err, m.persistFailedRestartAttempt(metadata.ID, status, err))
	}
	return nil
}

func (m *Manager) persistFailedRestartAttempt(instanceID string, status microvm.RestartStatus, startErr error) error {
	current, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	current.RestartStatus = current.RestartPolicy.FailedAttempt(status, time.Now().UTC())
	if current.RestartStatus.BlockedReason == microvm.RestartBlockedMaxAttemptsExceeded {
		return m.enterCrashLoop(&current, microvm.StateError, startErr)
	}
	return m.writeInstance(current)
}

func (m *Manager) maintainNetworks(ctx context.Context) {
	ticker := time.NewTicker(networkMaintenanceInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		if err := m.networks.Maintain(ctx); err != nil {
			m.logger.WarnContext(ctx, "could not maintain sandbox networking", "error", err)
		}
	}
}

func (m *Manager) listInstanceIDs() ([]string, error) {
	listing, err := instancestore.List(m.paths)
	if err != nil {
		return nil, err
	}
	instanceIDs := make([]string, 0, len(listing.Instances))
	for _, instance := range listing.Instances {
		instanceIDs = append(instanceIDs, instance.ID)
	}
	return instanceIDs, nil
}

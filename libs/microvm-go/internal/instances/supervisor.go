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
	"sync"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guestlog"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const (
	supervisionInterval        = 2 * time.Second
	networkMaintenanceInterval = time.Minute
)

const (
	unexpectedExitReason       = "the sandbox VM exited unexpectedly"
	interruptedByRestartReason = "the sandbox VM stopped while the machine daemon was restarting"
	crashLoopReasonFormat      = "the sandbox VM stopped unexpectedly after %d automatic restarts; automatic restarts are stopped"
)

func (m *Manager) Run(ctx context.Context) error {
	var inFlight sync.WaitGroup
	defer m.background.Wait()
	defer inFlight.Wait()
	inFlight.Go(func() { m.admission.Supervise(ctx) })
	inFlight.Go(func() { m.maintainNetworks(ctx) })
	inFlight.Go(func() { m.networks.Run(ctx) })
	inFlight.Go(func() { m.launcher.SuperviseConsoleLogs(ctx, m.listInstanceIDs) })
	inFlight.Go(func() { m.templates.VerifyStored(ctx) })
	inFlight.Go(func() { m.templates.ScheduleSeeds(ctx) })
	inFlight.Go(func() { m.templatePool.Fill(ctx) })
	inFlight.Go(func() { m.templates.SuperviseCollection(ctx) })
	inFlight.Go(func() { m.builds.Run(ctx) })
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
	poolErr := m.templatePool.Drain(ctx)
	m.networks.WaitReleased()
	if poolErr != nil {
		return fmt.Errorf("drain the runtime template pool: %w", poolErr)
	}
	return nil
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
	if vmKind(metadata).Internal() || metadata.PoolMember() {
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
	if (metadata.State == microvm.StateStarted || metadata.State == microvm.StatePaused) && !m.launcher.VM(vmSpec(metadata)).Running(ctx) {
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
		return m.superviseRunning(&metadata)
	}
	if metadata.RestartPolicy == nil || metadata.RestartStatus.BlockedReason == microvm.RestartBlockedManualStop {
		return nil
	}
	return m.restartInstanceLocked(ctx, &metadata)
}

func (m *Manager) superviseRunning(metadata *instancestore.Record) error {
	if restartStatusIsStable(*metadata, time.Now().UTC()) {
		metadata.RestartStatus = microvm.RestartStatus{}
		return m.writeInstance(*metadata)
	}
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

func (m *Manager) recordUnexpectedExit(ctx context.Context, metadata *instancestore.Record) error {
	if err := m.readWorkloadExit(metadata); err != nil {
		m.logger.WarnContext(ctx, "failed to read instance workload exit status", "instance_id", metadata.ID, "error", err)
	}
	if err := m.launcher.VM(vmSpec(*metadata)).Stop(ctx, microvm.StopRequest{}); err != nil {
		return fmt.Errorf("clean up exited instance process resources: %w", err)
	}
	if err := m.releaseGPUDevices(ctx, metadata); err != nil {
		return fmt.Errorf("release GPU lease after unexpected instance exit: %w", err)
	}
	now := time.Now().UTC()
	restart := metadata.State == microvm.StateStarted
	metadata.PID = 0
	metadata.StoppedAt = &now
	recordUnplannedStop(metadata, unexpectedExitReason, restart, now)
	if err := m.PersistState(metadata, microvm.StateStopped); err != nil {
		return fmt.Errorf("persist unexpected instance exit: %w", err)
	}
	return nil
}

func recordUnplannedStop(metadata *instancestore.Record, reason string, restart bool, now time.Time) {
	if metadata.ExitMessage == "" {
		metadata.ExitMessage = reason
	}
	metadata.RestartStatus.LastReason = microvm.RestartUnexpectedExit
	if !restart {
		metadata.RestartStatus.BlockedReason = microvm.RestartBlockedInterrupted
		metadata.RestartStatus.NextAttemptAt = nil
		return
	}
	metadata.RestartStatus = metadata.RestartPolicy.Schedule(metadata.RestartStatus, now)
}

func (m *Manager) readWorkloadExit(metadata *instancestore.Record) error {
	if metadata == nil || metadata.ExitCode != nil {
		return nil
	}
	record, found, err := guestlog.ReadLatestExit(
		m.paths.InstanceAppLog(metadata.ID),
		guestlog.DefaultTailSize,
		metadata.GenerationID,
	)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if found {
		code := record.Code
		metadata.ExitCode = &code
		metadata.ExitMessage = record.Message
	}
	return nil
}

func (m *Manager) restartInstanceLocked(ctx context.Context, metadata *instancestore.Record) error {
	if metadata.RestartStatus.BlockedReason != "" || !metadata.RestartPolicy.ShouldRestart(metadata.ExitCode) {
		return nil
	}
	now := time.Now().UTC()
	status, shouldRestart := metadata.RestartPolicy.PrepareAttempt(metadata.RestartStatus, now)
	metadata.RestartStatus = status
	if status.BlockedReason == microvm.RestartBlockedMaxAttemptsExceeded {
		return m.enterCrashLoop(metadata)
	}
	if err := m.writeInstance(*metadata); err != nil {
		return err
	}
	if !shouldRestart {
		return nil
	}
	if err := m.startLocked(ctx, metadata.ID, microvm.StartRequest{}); err != nil {
		return errors.Join(err, m.persistFailedRestartAttempt(metadata.ID, status))
	}
	return nil
}

func (m *Manager) enterCrashLoop(metadata *instancestore.Record) error {
	metadata.ExitMessage = fmt.Sprintf(crashLoopReasonFormat, metadata.RestartStatus.Attempts)
	if err := m.PersistState(metadata, microvm.StateError); err != nil {
		return fmt.Errorf("persist crash-looping instance: %w", err)
	}
	return nil
}

func (m *Manager) persistFailedRestartAttempt(instanceID string, status microvm.RestartStatus) error {
	current, err := m.readInstance(instanceID)
	if err != nil {
		return err
	}
	current.RestartStatus = current.RestartPolicy.FailedAttempt(status, time.Now().UTC())
	if current.RestartStatus.BlockedReason == microvm.RestartBlockedMaxAttemptsExceeded {
		return m.enterCrashLoop(&current)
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

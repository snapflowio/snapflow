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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/internal/guestlog"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/restartpolicy"
	"github.com/snapflowio/microvm-go/types"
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

func (b *Backend) Run(ctx context.Context) error {
	var inFlight sync.WaitGroup
	defer b.background.Wait()
	defer inFlight.Wait()
	inFlight.Go(func() { b.superviseDiskUsage(ctx) })
	inFlight.Go(func() { b.maintainNetworks(ctx) })
	inFlight.Go(func() { b.networks.Run(ctx) })
	inFlight.Go(func() { b.superviseConsoleLogs(ctx) })
	inFlight.Go(func() { b.templates.VerifyStored(ctx) })
	inFlight.Go(func() { b.scheduleTemplateSeeds(ctx) })
	inFlight.Go(func() { b.fillTemplatePools(ctx) })
	inFlight.Go(func() { b.collectTemplates(ctx) })
	inFlight.Go(func() { b.builds.Run(ctx) })
	ticker := time.NewTicker(supervisionInterval)
	defer ticker.Stop()
	for {
		b.superviseAll(ctx, &inFlight)
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (b *Backend) Shutdown(ctx context.Context) error {
	poolErr := b.drainTemplatePool(ctx)
	b.networks.WaitReleased()
	if poolErr != nil {
		return fmt.Errorf("drain the runtime template pool: %w", poolErr)
	}
	return nil
}

func (b *Backend) superviseAll(ctx context.Context, inFlight *sync.WaitGroup) {
	listing, err := state.ListInstances(b.paths)
	if err != nil {
		slog.WarnContext(ctx, "failed to list instances for supervision", "error", err)
		return
	}
	for _, instance := range listing.Instances {
		if !supervisionEligible(instance) || !b.beginSupervision(instance.ID) {
			continue
		}
		inFlight.Go(func() {
			defer b.endSupervision(instance.ID)
			if err := b.superviseInstance(ctx, instance.ID); err != nil && !errors.Is(err, context.Canceled) {
				slog.WarnContext(ctx, "instance supervision failed", "instance_id", instance.ID, "error", err)
			}
		})
	}
}

func supervisionEligible(metadata state.InstanceMetadata) bool {
	if isInternalVM(metadata) || isPoolMember(metadata) {
		return false
	}
	if metadata.State == types.RuntimeStateStarted || metadata.State == types.RuntimeStatePaused {
		return true
	}
	return metadata.RestartPolicy != nil &&
		metadata.RestartStatus.BlockedReason != restartpolicy.BlockedReasonManualStop &&
		(metadata.State == types.RuntimeStateStopped || metadata.State == types.RuntimeStateError)
}

func (b *Backend) beginSupervision(id string) bool {
	b.supervisionMu.Lock()
	defer b.supervisionMu.Unlock()
	if _, exists := b.supervising[id]; exists {
		return false
	}
	b.supervising[id] = struct{}{}
	return true
}

func (b *Backend) endSupervision(id string) {
	b.supervisionMu.Lock()
	delete(b.supervising, id)
	b.supervisionMu.Unlock()
}

func (b *Backend) superviseInstance(ctx context.Context, id string) error {
	guard, err := b.lifecycle.Lock(ctx, id)
	if err != nil {
		return fmt.Errorf("acquire supervision lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := b.readInstance(id)
	if err != nil {
		return err
	}
	if !supervisionEligible(metadata) {
		return nil
	}
	if (metadata.State == types.RuntimeStateStarted || metadata.State == types.RuntimeStatePaused) && !b.processRunning(ctx, metadata) {
		if err := b.recordUnexpectedExit(ctx, &metadata); err != nil {
			return err
		}
	}
	if metadata.State == types.RuntimeStatePaused {
		return nil
	}
	if metadata.State == types.RuntimeStateStarted {
		return b.superviseRunning(&metadata)
	}
	if metadata.RestartPolicy == nil || metadata.RestartStatus.BlockedReason == restartpolicy.BlockedReasonManualStop {
		return nil
	}
	return b.restartInstanceLocked(ctx, &metadata)
}

func (b *Backend) superviseRunning(metadata *state.InstanceMetadata) error {
	if restartStatusIsStable(*metadata, time.Now().UTC()) {
		metadata.RestartStatus = restartpolicy.Status{}
		return b.writeInstance(*metadata)
	}
	return nil
}

func restartStatusIsStable(metadata state.InstanceMetadata, now time.Time) bool {
	if metadata.RestartPolicy == nil || metadata.StartedAt == nil || metadata.RestartStatus.Attempts == 0 {
		return false
	}
	stableSince := metadata.StartedAt.UTC()
	if metadata.RestartStatus.LastAttemptAt != nil && metadata.RestartStatus.LastAttemptAt.After(stableSince) {
		stableSince = metadata.RestartStatus.LastAttemptAt.UTC()
	}
	return !now.Before(stableSince.Add(metadata.RestartPolicy.StableAfter))
}

func (b *Backend) recordUnexpectedExit(ctx context.Context, metadata *state.InstanceMetadata) error {
	if err := b.readWorkloadExit(metadata); err != nil {
		slog.WarnContext(ctx, "failed to read instance workload exit status", "instance_id", metadata.ID, "error", err)
	}
	if err := b.stopVM(ctx, metadata); err != nil {
		return fmt.Errorf("clean up exited instance process resources: %w", err)
	}
	if err := b.releaseGPUDevices(ctx, metadata); err != nil {
		return fmt.Errorf("release GPU lease after unexpected instance exit: %w", err)
	}
	now := time.Now().UTC()
	restart := metadata.State == types.RuntimeStateStarted
	metadata.PID = 0
	metadata.StoppedAt = &now
	recordUnplannedStop(metadata, unexpectedExitReason, restart, now)
	if err := b.persistRuntimeState(metadata, types.RuntimeStateStopped); err != nil {
		return fmt.Errorf("persist unexpected instance exit: %w", err)
	}
	return nil
}

func recordUnplannedStop(metadata *state.InstanceMetadata, reason string, restart bool, now time.Time) {
	if metadata.ExitMessage == "" {
		metadata.ExitMessage = reason
	}
	metadata.RestartStatus.LastReason = restartpolicy.ReasonUnexpectedExit
	if !restart {
		metadata.RestartStatus.BlockedReason = restartpolicy.BlockedReasonInterrupted
		metadata.RestartStatus.NextAttemptAt = nil
		return
	}
	metadata.RestartStatus = restartpolicy.ScheduleRestart(metadata.RestartPolicy, metadata.RestartStatus, now)
}

func (b *Backend) readWorkloadExit(metadata *state.InstanceMetadata) error {
	if metadata == nil || metadata.ExitCode != nil {
		return nil
	}
	record, found, err := guestlog.ReadLatestExit(
		b.paths.InstanceAppLog(metadata.ID),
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

func (b *Backend) restartInstanceLocked(ctx context.Context, metadata *state.InstanceMetadata) error {
	if metadata.RestartStatus.BlockedReason != "" || !restartpolicy.ShouldRestart(metadata.RestartPolicy, metadata.ExitCode) {
		return nil
	}
	now := time.Now().UTC()
	status, shouldRestart := restartpolicy.PrepareAttempt(metadata.RestartPolicy, metadata.RestartStatus, now)
	metadata.RestartStatus = status
	if status.BlockedReason == restartpolicy.BlockedReasonMaxAttemptsExceeded {
		return b.enterCrashLoop(metadata)
	}
	if err := b.writeInstance(*metadata); err != nil {
		return err
	}
	if !shouldRestart {
		return nil
	}
	if err := b.startLocked(ctx, metadata.ID, types.StartOptions{}); err != nil {
		return errors.Join(err, b.persistFailedRestartAttempt(metadata.ID, status))
	}
	return nil
}

func (b *Backend) enterCrashLoop(metadata *state.InstanceMetadata) error {
	metadata.ExitMessage = fmt.Sprintf(crashLoopReasonFormat, metadata.RestartStatus.Attempts)
	if err := b.persistRuntimeState(metadata, types.RuntimeStateError); err != nil {
		return fmt.Errorf("persist crash-looping instance: %w", err)
	}
	return nil
}

func (b *Backend) persistFailedRestartAttempt(instanceID string, status restartpolicy.Status) error {
	current, err := b.readInstance(instanceID)
	if err != nil {
		return err
	}
	current.RestartStatus = restartpolicy.FailedAttempt(current.RestartPolicy, status, time.Now().UTC())
	if current.RestartStatus.BlockedReason == restartpolicy.BlockedReasonMaxAttemptsExceeded {
		return b.enterCrashLoop(&current)
	}
	return b.writeInstance(current)
}

func (b *Backend) maintainNetworks(ctx context.Context) {
	ticker := time.NewTicker(networkMaintenanceInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		if err := b.networks.Maintain(ctx); err != nil {
			slog.WarnContext(ctx, "could not maintain sandbox networking", "error", err)
		}
	}
}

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
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/log"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	instanceReadyMessage            = "microVM instance ready"
	workloadExitedDuringBootMessage = "microVM workload exited during boot"
	guestBootFailedCode             = "GUEST_BOOT_FAILED"
)

type guestBoot struct {
	instance *vm.VM
	process  vmm.Process
}

type bootFailure func(ctx context.Context, boot guestBoot, cause error) error

func (m *Manager) failBoot(
	ctx context.Context,
	metadata *instancestore.Record,
	boot guestBoot,
	cause error,
	explain bootFailure,
) error {
	termination, err := m.bootWorkloadExit(*metadata, cause)
	if err != nil {
		return errors.Join(explain(ctx, boot, cause), fmt.Errorf("read the workload exit record: %w", err))
	}
	if termination == nil {
		return explain(ctx, boot, m.withGuestFailure(ctx, *metadata, cause))
	}
	return m.commitExitedBoot(ctx, metadata, boot.process, termination)
}

func (m *Manager) withGuestFailure(ctx context.Context, metadata instancestore.Record, cause error) error {
	if !errors.Is(cause, vmm.ErrProcessExited) {
		return cause
	}
	message, found, err := guestlog.ReadBootFailure(m.paths.InstanceAppLog(metadata.ID), metadata.BootConsoleOffset)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		m.logger.WarnContext(ctx, "failed to read why the guest stopped", "instance_id", metadata.ID, "error", err)
	}
	if !found {
		return cause
	}
	return fmt.Errorf("%w: %w", cause, &guest.ControlProblem{Code: guestBootFailedCode, Message: message})
}

func (m *Manager) bootWorkloadExit(metadata instancestore.Record, cause error) (*guest.Termination, error) {
	if !errors.Is(cause, vmm.ErrProcessExited) {
		return nil, nil
	}
	return m.latestWorkloadExit(metadata)
}

func (m *Manager) commitExitedBoot(
	ctx context.Context,
	metadata *instancestore.Record,
	process vmm.Process,
	termination *guest.Termination,
) error {
	cleanupCtx := context.WithoutCancel(ctx)
	if err := m.launcher.Terminate(cleanupCtx, process); err != nil {
		return fmt.Errorf("reap the exited VMM process: %w", err)
	}
	if err := m.cleanupExitedRuntimeArtifacts(cleanupCtx, *metadata); err != nil {
		return err
	}
	if err := m.releaseGPUDevices(cleanupCtx, metadata); err != nil {
		return fmt.Errorf("release GPU lease after the workload exited during boot: %w", err)
	}
	now := time.Now().UTC()
	metadata.PID = 0
	metadata.StoppedAt = &now
	metadata.Termination = termination
	recordUnplannedStop(metadata, unexpectedExitReason, true, now)
	if err := m.PersistState(metadata, microvm.StateStopped); err != nil {
		return fmt.Errorf("persist instance whose workload exited during boot: %w", err)
	}
	m.logExitedBoot(ctx, *metadata)
	return nil
}

func (m *Manager) failRestoredGuest(ctx context.Context, attempt *restoreAttempt, cause error) error {
	termination, err := m.bootWorkloadExit(attempt.metadata, cause)
	if err != nil || termination == nil {
		failure := m.snapshots.ResumeFailure(ctx, m.restoredVMMDiagnostics(attempt.metadata), attempt.process, cause)
		if err != nil {
			return errors.Join(failure, fmt.Errorf("read the workload exit record: %w", err))
		}
		return failure
	}
	return m.commitExitedRestore(ctx, attempt, termination)
}

func (m *Manager) commitExitedRestore(ctx context.Context, attempt *restoreAttempt, termination *guest.Termination) error {
	if err := m.snapshots.CleanupFailedRestore(context.WithoutCancel(ctx), &attempt.metadata, attempt.process); err != nil {
		return err
	}
	committed := attempt.metadata
	blockRestarts(&committed, microvm.RestartBlockedManualStop)
	discardErr := m.resetStoppedInstance(&committed, termination)
	if err := m.PersistState(&committed, microvm.StateStopped); err != nil {
		return errors.Join(discardErr, fmt.Errorf("persist instance whose workload exited during restore: %w", err))
	}
	attempt.metadata = committed
	if discardErr != nil {
		m.logger.WarnContext(ctx, "could not discard the restored snapshot after the workload exited", "instance_id", committed.ID, "error", discardErr)
	}
	m.logExitedBoot(ctx, committed)
	return nil
}

func (m *Manager) logInstanceReady(ctx context.Context, metadata instancestore.Record, timings []any) {
	if metadata.State != microvm.StateStarted {
		return
	}
	attributes := append([]any{"instance_id", metadata.ID, "vmm_version", metadata.VMMVersion}, timings...)
	m.logger.InfoContext(ctx, instanceReadyMessage, attributes...)
}

func (m *Manager) logExitedBoot(ctx context.Context, metadata instancestore.Record) {
	attributes := []any{"instance_id", metadata.ID, "reason", metadata.Termination.Reason, "message", metadata.Termination.Message}
	if metadata.Termination.ExitCode != nil {
		attributes = append(attributes, "exit_code", *metadata.Termination.ExitCode)
	}
	m.logger.InfoContext(ctx, workloadExitedDuringBootMessage, attributes...)
}

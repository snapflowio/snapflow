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
	"net"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/hypervisor"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/types"
)

const (
	volumeFreezeRenewalsPerLease = 3
	procRoot                     = "/proc"
	procIOFile                   = "io"
	procIOWriteBytesField        = "write_bytes"
)

var errVolumeFreezeLapsed = errors.New("guest volume freeze lease lapsed before the thaw; the copy may be torn")

func (b *Backend) freezeGuestVolumes(ctx context.Context, metadata state.InstanceMetadata, mountPaths []string) (context.Context, func() error, error) {
	if len(mountPaths) == 0 {
		return ctx, func() error { return nil }, nil
	}
	client, err := guestcontrol.NewClient(metadata.VsockSocket, metadata.ControlAuthToken)
	if err != nil {
		return nil, nil, err
	}
	frozenAt, err := b.freezeGuestVolumesUntilStalled(ctx, metadata, client, mountPaths)
	if err != nil {
		defer client.Close()
		return nil, nil, errors.Join(
			fmt.Errorf("freeze guest volumes: %w", err),
			resourcecleanup.Wrap("thaw guest volumes after failed freeze", thawGuestVolumes(ctx, client)),
		)
	}
	copyCtx, cancelCopy := context.WithCancelCause(ctx)
	renewCtx, stopRenewing := context.WithCancel(ctx)
	leaseEnd := make(chan time.Time, 1)
	go func() {
		leaseEnd <- renewGuestVolumeFreeze(renewCtx, client, frozenAt.Add(control.VolumeFreezeLease), cancelCopy)
	}()
	return copyCtx, func() error {
		defer client.Close()
		stopRenewing()
		heldUntil := <-leaseEnd
		cancelCopy(context.Canceled)
		lapsed := time.Now().After(heldUntil)
		thawErr := thawGuestVolumes(ctx, client)
		if volumeFreezeLapsed(thawErr) {
			lapsed, thawErr = true, nil
		}
		if lapsed {
			return errors.Join(errVolumeFreezeLapsed, thawErr)
		}
		return thawErr
	}, nil
}

func renewGuestVolumeFreeze(ctx context.Context, client *guestcontrol.Client, heldUntil time.Time, lapse context.CancelCauseFunc) time.Time {
	ticker := time.NewTicker(control.VolumeFreezeLease / volumeFreezeRenewalsPerLease)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return heldUntil
		case <-ticker.C:
		}
		sentAt := time.Now()
		err := client.RenewVolumeFreeze(ctx)
		switch {
		case err == nil:
			heldUntil = sentAt.Add(control.VolumeFreezeLease)
		case ctx.Err() != nil:
			return heldUntil
		case volumeFreezeLapsed(err):
			lapse(errVolumeFreezeLapsed)
			return time.Time{}
		default:
			slog.WarnContext(ctx, "could not renew the guest volume freeze lease", "error", err)
			if time.Now().After(heldUntil) {
				lapse(errVolumeFreezeLapsed)
			}
		}
	}
}

func thawGuestVolumes(ctx context.Context, client *guestcontrol.Client) error {
	defer client.Close()
	return client.ThawVolumes(context.WithoutCancel(ctx))
}

func thawGuestVolumesAfterSnapshot(ctx context.Context, client *guestcontrol.Client) error {
	if err := client.ThawVolumes(ctx); err != nil && !volumeFreezeLapsed(err) {
		return fmt.Errorf("thaw guest volumes: %w", err)
	}
	return nil
}

func volumeFreezeLapsed(err error) bool {
	var problem *guest.ControlProblem
	return errors.As(err, &problem) && problem.Code == control.VolumeFreezeLapsedCode
}

func (b *Backend) flushGuestVolumesBestEffort(ctx context.Context, metadata state.InstanceMetadata, runtimeState types.RuntimeState, operation string) {
	mountPaths := writableVolumeMountPaths(metadata)
	if len(mountPaths) == 0 || !guestMayAnswer(runtimeState) || !b.processRunning(ctx, metadata) {
		return
	}
	if err := b.flushGuestVolumes(ctx, metadata, runtimeState, mountPaths); err != nil {
		slog.WarnContext(ctx, "could not flush guest volumes; unsynced guest writes may be lost", "instance_id", metadata.ID, "operation", operation, "error", err)
	}
}

func (b *Backend) thawGuestVolumesBestEffort(ctx context.Context, metadata state.InstanceMetadata, operation string) {
	if len(writableVolumeMountPaths(metadata)) == 0 {
		return
	}
	client, err := guestcontrol.NewClient(metadata.VsockSocket, metadata.ControlAuthToken)
	if err != nil {
		warnGuestVolumeThaw(ctx, metadata.ID, operation, err)
		return
	}
	defer client.Close()
	warnGuestVolumeThaw(ctx, metadata.ID, operation, thawGuestVolumesAfterSnapshot(ctx, client))
}

func warnGuestVolumeThaw(ctx context.Context, instanceID, operation string, err error) {
	if err != nil {
		slog.WarnContext(ctx, "could not thaw guest volumes; the guest lease thaws them", "instance_id", instanceID, "operation", operation, "error", err)
	}
}

func guestMayAnswer(runtimeState types.RuntimeState) bool {
	switch runtimeState {
	case types.RuntimeStateStarted, types.RuntimeStatePaused, types.RuntimeStateStopping:
		return true
	default:
		return false
	}
}

func (b *Backend) resumePausedVM(ctx context.Context, metadata state.InstanceMetadata, runtimeState types.RuntimeState) (bool, error) {
	if runtimeState == types.RuntimeStateStarted {
		return false, nil
	}
	paused, err := b.vmIsPaused(ctx, metadata)
	if err != nil {
		return false, fmt.Errorf("inspect the VM state: %w", err)
	}
	if !paused {
		return false, nil
	}
	if err := b.resumeVM(ctx, metadata); err != nil {
		return false, fmt.Errorf("resume the paused VM: %w", err)
	}
	return true, nil
}

func (b *Backend) flushGuestVolumes(ctx context.Context, metadata state.InstanceMetadata, runtimeState types.RuntimeState, mountPaths []string) error {
	if _, err := b.resumePausedVM(ctx, metadata, runtimeState); err != nil {
		return err
	}
	client, err := guestcontrol.NewClient(metadata.VsockSocket, metadata.ControlAuthToken)
	if err != nil {
		return err
	}
	defer client.Close()
	_, err = b.freezeGuestVolumesUntilStalled(ctx, metadata, client, mountPaths)
	return err
}

func (b *Backend) freezeGuestVolumesUntilStalled(ctx context.Context, metadata state.InstanceMetadata, client *guestcontrol.Client, mountPaths []string) (time.Time, error) {
	process := b.runningProcess(ctx, metadata)
	writeback := observeVMMWriteback(ctx, process, instanceMemoryBytes(metadata))
	var sentAt time.Time
	err := retryWhileRunning(
		ctx,
		process,
		func() error {
			sentAt = time.Now()
			return client.FreezeVolumes(ctx, mountPaths)
		},
		func(err error) bool {
			return guestRequestTimedOut(err) && writeback.advanced(ctx)
		},
	)
	return sentAt, err
}

func guestRequestTimedOut(err error) bool {
	var netErr net.Error
	return errors.As(err, &netErr) && netErr.Timeout()
}

type vmmWriteback struct {
	pid      int
	budget   int64
	first    int64
	previous int64
	observed bool
}

func observeVMMWriteback(ctx context.Context, process hypervisor.Process, budget int64) *vmmWriteback {
	writeback := &vmmWriteback{pid: process.PID, budget: budget}
	if !process.Running() {
		return writeback
	}
	written, err := processWrittenBytes(process.PID)
	if err != nil {
		slog.WarnContext(ctx, "could not observe the VMM writeback; a timed-out volume freeze is not retried", "pid", process.PID, "error", err)
		return writeback
	}
	writeback.first, writeback.previous, writeback.observed = written, written, true
	return writeback
}

func (writeback *vmmWriteback) advanced(ctx context.Context) bool {
	if !writeback.observed {
		return false
	}
	written, err := processWrittenBytes(writeback.pid)
	if err != nil {
		slog.WarnContext(ctx, "could not observe the VMM writeback", "pid", writeback.pid, "error", err)
		return false
	}
	if written <= writeback.previous || written-writeback.first > writeback.budget {
		return false
	}
	writeback.previous = written
	return true
}

func processWrittenBytes(pid int) (int64, error) {
	path := filepath.Join(procRoot, strconv.Itoa(pid), procIOFile)
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, fmt.Errorf("read %s: %w", path, err)
	}
	for line := range strings.Lines(string(data)) {
		field, value, found := strings.Cut(line, ":")
		if !found || field != procIOWriteBytesField {
			continue
		}
		written, err := strconv.ParseInt(strings.TrimSpace(value), 10, 64)
		if err != nil {
			return 0, fmt.Errorf("parse %s in %s: %w", procIOWriteBytesField, path, err)
		}
		return written, nil
	}
	return 0, fmt.Errorf("%s has no %s field", path, procIOWriteBytesField)
}

func writableVolumeMountPaths(metadata state.InstanceMetadata) []string {
	return selectedWritableVolumeMountPaths(metadata, func(string) bool { return true })
}

func backupVolumeMountPaths(metadata state.InstanceMetadata, work []volumeBackupWork) []string {
	selected := make(map[string]struct{}, len(work))
	for _, item := range work {
		selected[item.volumeID] = struct{}{}
	}
	return selectedWritableVolumeMountPaths(metadata, func(volumeID string) bool {
		_, backedUp := selected[volumeID]
		return backedUp
	})
}

func selectedWritableVolumeMountPaths(metadata state.InstanceMetadata, include func(volumeID string) bool) []string {
	var mountPaths []string
	for _, attachment := range metadata.VolumeAttachments {
		if !attachment.ReadOnly && include(attachment.VolumeID) {
			mountPaths = append(mountPaths, attachment.MountPath)
		}
	}
	return mountPaths
}

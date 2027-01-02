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

package volumes

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

var errFreezeLapsed = errors.New("the volume freeze lapsed before the thaw; the copy may be torn")

type VM interface {
	Process(ctx context.Context) vmm.Process
	ResumeIfPaused(ctx context.Context) (bool, error)
	WithWorkloadSaved(ctx context.Context, operation string, run func() error) error
	WrittenBytes(ctx context.Context, process vmm.Process) (int64, error)
	FreezeDisks(process vmm.Process, serials []string) (vmm.DiskFreeze, error)
}

type Instance struct {
	ID               string
	VsockSocket      string
	ControlAuthToken string
	MemoryBytes      int64
	Attachments      []MountedVolume
	VM               VM
}

func (instance Instance) controlClient() (*controlclient.Client, error) {
	return controlclient.NewClient(instance.VsockSocket, instance.ControlAuthToken)
}

func (m *Manager) freeze(ctx context.Context, instance Instance, mountPaths []string) (context.Context, func() error, error) {
	if len(mountPaths) == 0 {
		return ctx, func() error { return nil }, nil
	}
	client, err := instance.controlClient()
	if err != nil {
		return nil, nil, err
	}
	process := instance.VM.Process(ctx)
	frozen := frozenVolumes{client: client}
	frozenAt, err := m.RetryWhileWriteback(ctx, instance, func() error { return client.FreezeVolumes(ctx, mountPaths) })
	if err == nil && m.features.HostMountedDisks {
		frozen.disks, err = instance.VM.FreezeDisks(process, DiskSerials(instance.Attachments, mountPaths))
	}
	if err != nil {
		thawErr := frozen.thaw(ctx)
		if thawErr != nil {
			thawErr = fmt.Errorf("thaw guest volumes after failed freeze: %w", thawErr)
		}
		return nil, nil, errors.Join(fmt.Errorf("freeze guest volumes: %w", err), thawErr)
	}
	copyCtx, cancelCopy := context.WithCancelCause(ctx)
	renewCtx, stopRenewing := context.WithCancel(ctx)
	leaseEnd := make(chan time.Time, 1)
	go func() {
		leaseEnd <- m.renewFreeze(renewCtx, frozen, frozenAt.Add(guestcontrol.VolumeFreezeLease), cancelCopy)
	}()
	return copyCtx, func() error {
		stopRenewing()
		heldUntil := <-leaseEnd
		cancelCopy(context.Canceled)
		lapsed := time.Now().After(heldUntil)
		thawErr := frozen.thaw(ctx)
		if lapsed || freezeLapsed(thawErr) {
			return errors.Join(errFreezeLapsed, thawErr)
		}
		return thawErr
	}, nil
}

func (m *Manager) renewFreeze(ctx context.Context, frozen frozenVolumes, heldUntil time.Time, lapse context.CancelCauseFunc) time.Time {
	ticker := time.NewTicker(guestcontrol.VolumeFreezeLease / vmm.FreezeRenewalsPerLease)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return heldUntil
		case <-ticker.C:
		}
		sentAt := time.Now()
		err := frozen.renew(ctx)
		switch {
		case err == nil:
			heldUntil = sentAt.Add(guestcontrol.VolumeFreezeLease)
		case ctx.Err() != nil:
			return heldUntil
		case freezeLapsed(err):
			lapse(errFreezeLapsed)
			return time.Time{}
		default:
			m.logger.WarnContext(ctx, "could not renew the volume freeze lease", "error", err)
			if time.Now().After(heldUntil) {
				lapse(errFreezeLapsed)
			}
		}
	}
}

type frozenVolumes struct {
	client *controlclient.Client
	disks  vmm.DiskFreeze
}

func (frozen frozenVolumes) renew(ctx context.Context) error {
	if err := frozen.client.RenewVolumeFreeze(ctx); err != nil || frozen.disks == nil {
		return err
	}
	return frozen.disks.Renew()
}

func (frozen frozenVolumes) thaw(ctx context.Context) error {
	defer frozen.client.Close()
	var diskErr error
	if frozen.disks != nil {
		diskErr = frozen.disks.Thaw()
	}
	return errors.Join(diskErr, frozen.client.ThawVolumes(context.WithoutCancel(ctx)))
}

func ThawAfterSnapshot(ctx context.Context, client *controlclient.Client) error {
	if err := client.ThawVolumes(ctx); err != nil && !freezeLapsed(err) {
		return fmt.Errorf("thaw guest volumes: %w", err)
	}
	return nil
}

func freezeLapsed(err error) bool {
	var problem *guest.ControlProblem
	return errors.Is(err, vmm.ErrFreezeLapsed) || errors.As(err, &problem) && problem.Code == guestcontrol.VolumeFreezeLapsedCode
}

func (m *Manager) FlushBestEffort(ctx context.Context, instance Instance, state microvm.State, operation string) {
	mountPaths := WritableMountPaths(instance.Attachments)
	if len(mountPaths) == 0 || !guestMayAnswer(state) || !instance.VM.Process(ctx).Running() {
		return
	}
	if err := m.flush(ctx, instance, state, mountPaths); err != nil {
		m.logger.WarnContext(ctx, "could not flush guest volumes; unsynced guest writes may be lost", "instance_id", instance.ID, "operation", operation, "error", err)
	}
}

func (m *Manager) ThawBestEffort(ctx context.Context, instance Instance, operation string) {
	if len(WritableMountPaths(instance.Attachments)) == 0 {
		return
	}
	client, err := instance.controlClient()
	if err != nil {
		m.WarnThaw(ctx, instance.ID, operation, err)
		return
	}
	defer client.Close()
	m.WarnThaw(ctx, instance.ID, operation, ThawAfterSnapshot(ctx, client))
}

func (m *Manager) WarnThaw(ctx context.Context, instanceID, operation string, err error) {
	if err != nil {
		m.logger.WarnContext(ctx, "could not thaw guest volumes; the guest lease thaws them", "instance_id", instanceID, "operation", operation, "error", err)
	}
}

func guestMayAnswer(state microvm.State) bool {
	switch state {
	case microvm.StateStarted, microvm.StatePaused, microvm.StateStopping:
		return true
	default:
		return false
	}
}

func (m *Manager) flush(ctx context.Context, instance Instance, state microvm.State, mountPaths []string) error {
	if state != microvm.StateStarted {
		if _, err := instance.VM.ResumeIfPaused(ctx); err != nil {
			return err
		}
	}
	client, err := instance.controlClient()
	if err != nil {
		return err
	}
	defer client.Close()
	_, err = m.RetryWhileWriteback(ctx, instance, func() error { return client.FreezeVolumes(ctx, mountPaths) })
	return err
}

func (m *Manager) RetryWhileWriteback(ctx context.Context, instance Instance, operation func() error) (time.Time, error) {
	process := instance.VM.Process(ctx)
	writeback := m.observeWriteback(ctx, instance.VM, process, instance.MemoryBytes)
	var sentAt time.Time
	err := process.RetryWhileRunning(
		ctx,
		func() error {
			sentAt = time.Now()
			return operation()
		},
		func(err error) bool {
			return vmsocket.RequestTimedOut(err) && writeback.advanced(ctx)
		},
	)
	return sentAt, err
}

func DiskSerials(attachments []MountedVolume, mountPaths []string) []string {
	var serials []string
	for index, attachment := range attachments {
		if slices.Contains(mountPaths, attachment.MountPath) {
			serials = append(serials, guestconfig.VolumeDiskSerial(index))
		}
	}
	return serials
}

func WritableMountPaths(attachments []MountedVolume) []string {
	return selectedWritableMountPaths(attachments, func(string) bool { return true })
}

func selectedWritableMountPaths(attachments []MountedVolume, include func(volumeID string) bool) []string {
	var mountPaths []string
	for _, attachment := range attachments {
		if !attachment.ReadOnly && include(attachment.VolumeID) {
			mountPaths = append(mountPaths, attachment.MountPath)
		}
	}
	return mountPaths
}

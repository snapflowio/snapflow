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

//go:build linux

package guestinit

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/volume"
)

const (
	volumeBusyCode        = "VOLUME_BUSY"
	volumeUnavailableCode = "VOLUME_UNAVAILABLE"
)

func (p *podSupervisor) ArchiveVolume(ctx context.Context, request microvm.VolumeArchive, sink io.Writer) error {
	return p.withDataVolume(func(dataVolume *os.Root) error {
		if !request.Quiesce {
			return volume.ArchiveDirectory(ctx, dataVolume, request.Path, sink)
		}
		return p.atRest(ctx, func() error {
			return volume.ArchiveDirectory(ctx, dataVolume, request.Path, sink)
		})
	})
}

func (p *podSupervisor) ExtractVolume(ctx context.Context, path string, source io.Reader) error {
	return p.withDataVolume(func(dataVolume *os.Root) error {
		restore, err := volume.StageRestore(ctx, dataVolume, path, source)
		if err != nil {
			return err
		}
		replaceErr := p.atRest(ctx, func() error { return p.replaceVolume(restore) })
		return errors.Join(replaceErr, restore.Discard())
	})
}

func (p *podSupervisor) replaceVolume(restore *volume.Restore) error {
	if err := restore.Exchange(); err != nil {
		return err
	}
	if err := p.rebindVolumes(); err != nil {
		return errors.Join(err, restore.Exchange(), p.rebindVolumes())
	}
	return nil
}

func (p *podSupervisor) rebindVolumes() error {
	for _, container := range p.containers {
		if err := container.runtime.rebindVolumes(p.volumes); err != nil {
			return fmt.Errorf("remount the volumes of container %q: %w", container.name(), err)
		}
	}
	return nil
}

func (p *podSupervisor) withDataVolume(operation func(dataVolume *os.Root) error) error {
	if !p.volumeMu.TryLock() {
		return &guest.ControlProblem{Status: http.StatusConflict, Code: volumeBusyCode, Message: "The data volume is already being archived or restored"}
	}
	defer p.volumeMu.Unlock()
	path, found := p.VolumeMountSource(guest.ServiceDataVolumePath)
	if !found {
		return &guest.ControlProblem{Status: http.StatusConflict, Code: volumeUnavailableCode, Message: "The pod has no data volume"}
	}
	dataVolume, err := os.OpenRoot(path)
	if err != nil {
		return fmt.Errorf("open the data volume: %w", err)
	}
	return errors.Join(operation(dataVolume), dataVolume.Close())
}

func (p *podSupervisor) atRest(ctx context.Context, operation func() error) error {
	defer p.resume()
	if err := p.quiesce(ctx); err != nil {
		return err
	}
	return operation()
}

func (p *podSupervisor) quiesce(ctx context.Context) error {
	p.mu.Lock()
	if p.phase != podSupervising || p.stopping {
		p.mu.Unlock()
		return &guest.ControlProblem{Status: http.StatusConflict, Code: podNotRunningCode, Message: "The pod is not running"}
	}
	p.quiesced = true
	p.mu.Unlock()
	p.notify()
	stopCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), guest.MaximumWorkloadStopGrace+guest.WorkloadDrainResponseMargin)
	defer cancel()
	p.terminateInOrder(stopCtx, func(container *containerSupervisor) time.Duration { return container.spec().StopGrace() })
	endedCtx, cancelEnded := context.WithTimeout(context.WithoutCancel(ctx), guest.WorkloadDrainResponseMargin)
	defer cancelEnded()
	if err := p.awaitEnded(endedCtx, p.containers); err != nil {
		return err
	}
	syscall.Sync()
	return context.Cause(ctx)
}

func (p *podSupervisor) resume() {
	syscall.Sync()
	p.mu.Lock()
	p.quiesced = false
	stopping := p.stopping
	p.mu.Unlock()
	if stopping {
		return
	}
	for _, container := range p.containers {
		container.mu.Lock()
		parked := container.parked
		container.mu.Unlock()
		if parked {
			container.reactivate()
		}
	}
	p.notify()
}

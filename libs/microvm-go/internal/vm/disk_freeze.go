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
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	operationFreezeDisks = "freeze instance disks"
	featureFreezeDisks   = "freezing the disks of a running workload"
)

var errExitedWhileFrozen = errors.New("the sandbox exited while its disks were frozen")

func (v *VM) FreezeDisks(process vmm.Process, serials []string) (vmm.DiskFreeze, error) {
	freezer, err := v.diskFreezer()
	if err != nil {
		return nil, err
	}
	return freezer.FreezeDisks(process, serials, guestcontrol.VolumeFreezeLease)
}

func (v *VM) ThawDisks(process vmm.Process, serials []string) error {
	freezer, err := v.diskFreezer()
	if err != nil {
		return err
	}
	return freezer.ThawDisks(process, serials)
}

func (v *VM) diskFreezer() (vmm.DiskFreezer, error) {
	freezer, ok := v.launcher.backend.(vmm.DiskFreezer)
	return freezer, microvm.RequireFeature(ok, operationFreezeDisks, featureFreezeDisks)
}

func (v *VM) WithDisksFrozen(ctx context.Context, serials []string, run func(context.Context) error) (returnErr error) {
	process := v.Process(ctx)
	freeze, err := v.FreezeDisks(process, serials)
	if err != nil {
		return err
	}
	runCtx, cancelRun := context.WithCancelCause(ctx)
	renewCtx, stopRenewing := context.WithCancel(ctx)
	renewed := make(chan struct{})
	go func() {
		defer close(renewed)
		renewDiskFreeze(renewCtx, process, freeze, cancelRun)
	}()
	defer func() {
		stopRenewing()
		<-renewed
		returnErr = errors.Join(returnErr, context.Cause(runCtx), freeze.Thaw())
		cancelRun(nil)
	}()
	return run(runCtx)
}

func renewDiskFreeze(ctx context.Context, process vmm.Process, freeze vmm.DiskFreeze, interrupt context.CancelCauseFunc) {
	ticker := time.NewTicker(guestcontrol.VolumeFreezeLease / vmm.FreezeRenewalsPerLease)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
		if !process.Running() {
			interrupt(errExitedWhileFrozen)
			return
		}
		if err := freeze.Renew(); err != nil {
			interrupt(fmt.Errorf("renew the disk freeze: %w", err))
			return
		}
	}
}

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

package gpu

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/snapflowio/microvm-go"
)

type activeLeases struct {
	instances map[string]struct{}
	devices   map[string]struct{}
}

func (a *Allocator) Reconcile(ctx context.Context) error {
	leases, result, err := readLeases(a.paths)
	if err != nil {
		return err
	}
	if len(leases) == 0 {
		return errors.Join(result...)
	}
	active, err := a.activeLeases()
	if err != nil {
		return errors.Join(append(result, err)...)
	}
	for _, lease := range leases {
		if err := a.reconcileLease(ctx, lease, active); err != nil {
			result = append(result, err)
		}
	}
	return errors.Join(result...)
}

func (a *Allocator) activeLeases() (activeLeases, error) {
	active := activeLeases{instances: make(map[string]struct{}), devices: make(map[string]struct{})}
	holders, err := a.holders.GPUHolders()
	if err != nil {
		return active, err
	}
	for instanceID := range holders.Unreadable {
		active.instances[instanceID] = struct{}{}
	}
	for _, holder := range holders.Readable {
		if !reservesDevices(holder.State) || len(holder.Assignments) == 0 {
			continue
		}
		active.instances[holder.InstanceID] = struct{}{}
		for _, assignment := range holder.Assignments {
			markActive(active.devices, assignment)
		}
	}
	return active, nil
}

func (a *Allocator) reconcileLease(ctx context.Context, lease lease, active activeLeases) error {
	if strings.TrimSpace(lease.InstanceID) == "" {
		return fmt.Errorf("gpu lease journal %s has no instance id", lease.path)
	}
	if _, exists := active.instances[lease.InstanceID]; exists {
		return nil
	}
	if err := a.manager.Release(ctx, restorable(lease.Assignments, active.devices)); err != nil {
		return fmt.Errorf("restore orphaned GPU lease %s: %w", lease.InstanceID, err)
	}
	return removeLease(lease.path)
}

func reservesDevices(runtimeState microvm.State) bool {
	switch runtimeState {
	case microvm.StateCreating,
		microvm.StateStarting,
		microvm.StateStarted,
		microvm.StatePaused,
		microvm.StateRestoring,
		microvm.StateStopping,
		microvm.StateDestroying:
		return true
	default:
		return false
	}
}

func markActive(active map[string]struct{}, assignment Assignment) {
	if address := normalizePCIAddress(assignment.PCIAddress); address != "" {
		active[address] = struct{}{}
	}
	for _, binding := range assignment.Bindings {
		if address := normalizePCIAddress(binding.PCIAddress); address != "" {
			active[address] = struct{}{}
		}
	}
}

func restorable(assignments []Assignment, active map[string]struct{}) []Assignment {
	result := make([]Assignment, 0, len(assignments))
	for _, assignment := range assignments {
		if !isActive(assignment, active) {
			result = append(result, assignment)
		}
	}
	return result
}

func isActive(assignment Assignment, active map[string]struct{}) bool {
	if _, exists := active[normalizePCIAddress(assignment.PCIAddress)]; exists {
		return true
	}
	for _, binding := range assignment.Bindings {
		if _, exists := active[normalizePCIAddress(binding.PCIAddress)]; exists {
			return true
		}
	}
	return false
}

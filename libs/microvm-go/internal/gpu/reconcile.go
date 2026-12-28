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

package gpu

import (
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
)

func (a *Allocator) Reconcile() error {
	leases, unreadable, err := readLeases(a.paths)
	if err != nil {
		return err
	}
	if len(leases) == 0 && len(unreadable) == 0 {
		return nil
	}
	active, err := a.activeAssignments()
	if err != nil {
		return err
	}
	var failures []error
	for _, lost := range unreadable {
		if err := a.recoverLease(lost, active); err != nil {
			failures = append(failures, fmt.Errorf("recover GPU lease of %s: %w", lost.instanceID, errors.Join(lost.cause, err)))
		}
	}
	for _, lease := range leases {
		if _, exists := active[lease.InstanceID]; !exists {
			failures = append(failures, removeLease(lease.path))
		}
	}
	return errors.Join(failures...)
}

func (a *Allocator) activeAssignments() (map[string][]Assignment, error) {
	holders, err := a.holders.GPUHolders()
	if err != nil {
		return nil, err
	}
	active := make(map[string][]Assignment)
	for instanceID := range holders.Unreadable {
		active[instanceID] = nil
	}
	for _, holder := range holders.Readable {
		if reservesDevices(holder.State) && len(holder.Assignments) > 0 {
			active[holder.InstanceID] = holder.Assignments
		}
	}
	return active, nil
}

func (a *Allocator) recoverLease(lost unreadableLease, active map[string][]Assignment) error {
	assignments, exists := active[lost.instanceID]
	switch {
	case !exists:
		return removeLease(lost.path)
	case len(assignments) == 0:
		return nil
	default:
		return writeLease(a.paths, lost.instanceID, assignments)
	}
}

func reservesDevices(runtimeState microvm.State) bool {
	return usesDevices(runtimeState) || runtimeState == microvm.StateStopping || runtimeState == microvm.StateDestroying
}

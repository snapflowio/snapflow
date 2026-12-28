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
	"context"
	"errors"
	"fmt"
	"maps"
	"sync"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
)

const operationAssign = "assign GPUs"

type Holder struct {
	InstanceID  string
	State       microvm.State
	ScreenGPU   bool
	Assignments []Assignment
}

type Holders struct {
	Readable   []Holder
	Unreadable map[string]error
}

type HolderLister interface {
	GPUHolders() (Holders, error)
}

type Allocator struct {
	manager   Manager
	paths     datadir.Layout
	holders   HolderLister
	assigning sync.Mutex
	mu        sync.Mutex
	pending   map[string][]Assignment
	resuming  int
	offering  func(microvm.GPUCard) microvm.GPUOffering
}

type AssignRequest struct {
	InstanceID string
	Count      int64
	Screen     bool
	Resumes    bool
}

func NewAllocator(manager Manager, paths datadir.Layout, holders HolderLister) *Allocator {
	return &Allocator{manager: manager, paths: paths, holders: holders, pending: make(map[string][]Assignment), offering: offerAll}
}

func offerAll(microvm.GPUCard) microvm.GPUOffering { return microvm.GPUOffered }

func (a *Allocator) Offer(offering func(microvm.GPUCard) microvm.GPUOffering) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.offering = offering
}

func (a *Allocator) Assign(ctx context.Context, request AssignRequest) ([]Assignment, error) {
	if request.Count <= 0 {
		return nil, nil
	}
	if err := a.Release(request.InstanceID); err != nil {
		return nil, microvm.Errorf(microvm.CodeGPUAssignmentFailed, operationAssign, "release the GPUs of an earlier attempt: %v", err)
	}
	if request.Resumes {
		defer a.resume()()
	}
	if err := a.awaitCleanCards(ctx, request); err != nil {
		return nil, microvm.Errorf(microvm.CodeGPUAssignmentFailed, operationAssign, "wait for GPUs that are being cleaned: %w", err)
	}
	a.assigning.Lock()
	defer a.assigning.Unlock()
	a.setPending(request.InstanceID, nil)
	assignments, err := a.assignOffered(ctx, request)
	if err != nil {
		a.Finish(request.InstanceID)
		return nil, err
	}
	a.setPending(request.InstanceID, assignments)
	return assignments, nil
}

func (a *Allocator) assignOffered(ctx context.Context, request AssignRequest) ([]Assignment, error) {
	excluded, err := a.excluded(request.InstanceID)
	if err != nil {
		return nil, microvm.Errorf(microvm.CodeGPUAssignmentFailed, operationAssign, "inspect active GPU assignments: %v", err)
	}
	withheld := maps.Clone(excluded)
	lastChoice := make(map[string]struct{})
	if err := a.applyOfferings(withheld, lastChoice); err != nil {
		return nil, microvm.Errorf(microvm.CodeGPUAssignmentFailed, operationAssign, "list the offered GPUs: %v", err)
	}
	assignments, err := a.assignFrom(ctx, request, withheld, lastChoice)
	if request.Resumes && microvm.HasCode(err, microvm.CodeInsufficientGPU) {
		return a.assignFrom(ctx, request, excluded, lastChoice)
	}
	return assignments, err
}

func (a *Allocator) assignFrom(
	ctx context.Context, request AssignRequest, excluded, lastChoice map[string]struct{},
) ([]Assignment, error) {
	instanceID := request.InstanceID
	assignments, err := a.manager.Assign(ctx, Request{
		Count: request.Count, Screen: request.Screen, LastChoice: lastChoice,
		Commit: func(assignments []Assignment) error {
			return writeLease(a.paths, instanceID, assignments)
		},
	}, excluded)
	if err != nil {
		code := microvm.CodeGPUAssignmentFailed
		if errors.Is(err, ErrInsufficientDevices) {
			code = microvm.CodeInsufficientGPU
		}
		if microvm.HasCode(err, microvm.CodeUnsupported) {
			code = microvm.CodeUnsupported
		}
		return nil, microvm.Errorf(code, operationAssign, "assign passthrough GPU devices: %w", err)
	}
	return assignments, nil
}

func (a *Allocator) setPending(instanceID string, assignments []Assignment) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.pending[instanceID] = assignments
}

func (a *Allocator) Finish(instanceID string) {
	a.mu.Lock()
	delete(a.pending, instanceID)
	a.mu.Unlock()
}

func (a *Allocator) Release(instanceID string) error {
	return removeLease(a.paths.SystemGPULease(instanceID))
}

func (a *Allocator) Lost(assignments []Assignment) (string, error) {
	for _, assignment := range assignments {
		if reason, err := a.manager.lost(assignment); err != nil || reason != "" {
			return reason, err
		}
	}
	return "", nil
}

func DevicePaths(assignments []Assignment) []string {
	paths := make([]string, 0, len(assignments))
	for _, assignment := range assignments {
		paths = append(paths, assignment.DevicePath)
	}
	return paths
}

func (a *Allocator) excluded(instanceID string) (map[string]struct{}, error) {
	holders, err := a.holders.GPUHolders()
	if err != nil {
		return nil, fmt.Errorf("list instance metadata: %w", err)
	}
	unreadable := make([]error, 0, len(holders.Unreadable))
	for id, readErr := range holders.Unreadable {
		unreadable = append(unreadable, fmt.Errorf("list instance metadata %s: %w", id, readErr))
	}
	if err := errors.Join(unreadable...); err != nil {
		return nil, fmt.Errorf("list instance metadata: %w", err)
	}
	excluded := map[string]struct{}{}
	for _, holder := range holders.Readable {
		if holder.InstanceID != instanceID {
			exclude(excluded, holder.Assignments)
		}
	}
	if err := a.excludeLeased(excluded); err != nil {
		return nil, err
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	for id, assignments := range a.pending {
		if id != instanceID {
			exclude(excluded, assignments)
		}
	}
	return excluded, nil
}

func (a *Allocator) excludeLeased(excluded map[string]struct{}) error {
	leases, unreadable, err := readLeases(a.paths)
	if err != nil {
		return err
	}
	if len(unreadable) > 0 {
		return errors.New(unreadableLeaseReason)
	}
	for _, lease := range leases {
		exclude(excluded, lease.Assignments)
	}
	return nil
}

func exclude(excluded map[string]struct{}, assignments []Assignment) {
	for _, assignment := range assignments {
		excluded[normalizePCIAddress(assignment.PCIAddress)] = struct{}{}
	}
}

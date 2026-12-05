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
	"path/filepath"
	"sync"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/datadir"
	"github.com/snapflowio/microvm-go/internal/pci"
)

const operationAssign = "assign GPUs"

type Holder struct {
	InstanceID  string
	State       microvm.State
	PCIDevices  []string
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
	manager Manager
	paths   datadir.Layout
	holders HolderLister
	mu      sync.Mutex
	pending map[string][]string
}

func NewAllocator(manager Manager, paths datadir.Layout, holders HolderLister) *Allocator {
	return &Allocator{manager: manager, paths: paths, holders: holders, pending: make(map[string][]string)}
}

func (a *Allocator) Assign(ctx context.Context, instanceID string, count int64) ([]Assignment, error) {
	if count <= 0 {
		return nil, nil
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	excluded, err := a.excludedLocked(instanceID)
	if err != nil {
		return nil, microvm.Errorf(microvm.CodeGPUAssignmentFailed, operationAssign, "inspect active GPU assignments: %v", err)
	}
	assignments, err := a.manager.Assign(ctx, Request{
		Count: count,
		Commit: func(assignments []Assignment) error {
			return writeLease(a.paths, instanceID, assignments)
		},
		Clear: func() error {
			return removeLease(a.paths.SystemGPULease(instanceID))
		},
	}, excluded)
	if err != nil {
		code := microvm.CodeGPUAssignmentFailed
		if errors.Is(err, ErrInsufficientDevices) {
			code = microvm.CodeInsufficientGPU
		}
		return nil, microvm.Errorf(code, operationAssign, "assign passthrough GPU devices: %w", err)
	}
	paths := make([]string, 0, len(assignments))
	for _, assignment := range assignments {
		paths = appendExclusions(paths, assignment)
	}
	a.pending[instanceID] = paths
	return assignments, nil
}

func (a *Allocator) Finish(instanceID string) {
	a.mu.Lock()
	delete(a.pending, instanceID)
	a.mu.Unlock()
}

func (a *Allocator) Release(ctx context.Context, instanceID string, assignments []Assignment) error {
	if err := a.manager.Release(ctx, assignments); err != nil {
		return err
	}
	return removeLease(a.paths.SystemGPULease(instanceID))
}

func PCIPaths(assignments []Assignment) []string {
	paths := make([]string, 0, len(assignments))
	for _, assignment := range assignments {
		paths = append(paths, assignment.SysfsPath)
	}
	return paths
}

func (a *Allocator) excludedLocked(instanceID string) (map[string]struct{}, error) {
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
			excludeHolder(excluded, holder)
		}
	}
	for id, devices := range a.pending {
		if id == instanceID {
			continue
		}
		for _, device := range devices {
			exclude(excluded, device)
		}
	}
	return excluded, nil
}

func excludeHolder(excluded map[string]struct{}, holder Holder) {
	for _, device := range holder.PCIDevices {
		exclude(excluded, device)
	}
	for _, assignment := range holder.Assignments {
		exclude(excluded, assignment.PCIAddress)
		exclude(excluded, assignment.SysfsPath)
		for _, binding := range assignment.Bindings {
			exclude(excluded, binding.PCIAddress)
		}
	}
}

func appendExclusions(paths []string, assignment Assignment) []string {
	paths = append(paths, assignment.PCIAddress, assignment.SysfsPath)
	for _, binding := range assignment.Bindings {
		paths = append(paths, binding.PCIAddress, filepath.Join(pci.DevicesPath, binding.PCIAddress))
	}
	return paths
}

func exclude(excluded map[string]struct{}, device string) {
	if device == "" {
		return
	}
	excluded[device] = struct{}{}
	if base := filepath.Base(device); base != "." && base != string(filepath.Separator) {
		excluded[base] = struct{}{}
		excluded[filepath.Join(pci.DevicesPath, base)] = struct{}{}
	}
}

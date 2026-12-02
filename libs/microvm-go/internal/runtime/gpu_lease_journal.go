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
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/devices"
	"github.com/snapflowio/microvm-go/internal/atomicfile"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/state"
	"github.com/snapflowio/microvm-go/layout"
)

type GPULeaseJournal struct {
	Path        string              `json:"-"`
	InstanceID  string              `json:"instanceId"`
	Assignments []devices.GPUDevice `json:"assignments"`
}

func ReadGPULeaseJournals(paths layout.Paths) (journals []GPULeaseJournal, unreadable []error, err error) {
	directory := paths.SystemGPULeasesDir()
	entries, err := os.ReadDir(directory)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, fmt.Errorf("list GPU lease journals: %w", err)
	}
	extension := filepath.Ext(paths.SystemGPULease(""))
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != extension {
			continue
		}
		journal, err := readGPULeaseJournal(filepath.Join(directory, entry.Name()))
		if err != nil {
			unreadable = append(unreadable, err)
			continue
		}
		journals = append(journals, journal)
	}
	return journals, unreadable, nil
}

func readGPULeaseJournal(path string) (GPULeaseJournal, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return GPULeaseJournal{}, fmt.Errorf("read GPU lease journal %s: %w", path, err)
	}
	journal := GPULeaseJournal{Path: path}
	if err := json.Unmarshal(data, &journal); err != nil {
		return GPULeaseJournal{}, fmt.Errorf("decode GPU lease journal %s: %w", path, err)
	}
	return journal, nil
}

func (b *Backend) writeGPULeaseJournal(instanceID string, assignments []devices.GPUDevice) error {
	if err := state.ValidateInstanceID(instanceID); err != nil {
		return err
	}
	directory := b.paths.SystemGPULeasesDir()
	if err := os.MkdirAll(directory, filemode.PrivateDirectory); err != nil {
		return fmt.Errorf("create GPU lease journal directory: %w", err)
	}
	data, err := json.Marshal(GPULeaseJournal{InstanceID: instanceID, Assignments: assignments})
	if err != nil {
		return fmt.Errorf("encode GPU lease journal: %w", err)
	}
	if err := atomicfile.Replace(b.paths.SystemGPULease(instanceID), data, filemode.PrivateFile); err != nil {
		return fmt.Errorf("commit GPU lease journal: %w", err)
	}
	if err := atomicfile.Commit(b.paths.SystemGPULease(instanceID)); err != nil {
		return fmt.Errorf("commit GPU lease journal: %w", err)
	}
	return nil
}

func (b *Backend) removeGPULeaseJournal(instanceID string) error {
	return removeFileDurably(b.paths.SystemGPULease(instanceID))
}

func removeFileDurably(path string) error {
	err := os.Remove(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	return atomicfile.Commit(filepath.Dir(path))
}

func (b *Backend) reconcileGPULeaseJournals(ctx context.Context) error {
	journals, result, err := ReadGPULeaseJournals(b.paths)
	if err != nil {
		return err
	}
	if len(journals) == 0 {
		return errors.Join(result...)
	}
	active, err := b.activeGPULeases()
	if err != nil {
		return errors.Join(append(result, err)...)
	}
	for _, journal := range journals {
		if err := b.reconcileGPULeaseJournal(ctx, journal, active); err != nil {
			result = append(result, err)
		}
	}
	return errors.Join(result...)
}

type activeGPULeases struct {
	instances map[string]struct{}
	devices   map[string]struct{}
}

func (b *Backend) activeGPULeases() (activeGPULeases, error) {
	active := activeGPULeases{instances: make(map[string]struct{}), devices: make(map[string]struct{})}
	listing, err := state.ListInstances(b.paths)
	if err != nil {
		return active, err
	}
	for instanceID := range listing.Unreadable {
		active.instances[instanceID] = struct{}{}
	}
	for _, metadata := range listing.Instances {
		if !reservesGPUDevices(metadata.State) || len(metadata.GPUAssignments) == 0 {
			continue
		}
		active.instances[metadata.ID] = struct{}{}
		for _, assignment := range metadata.GPUAssignments {
			markGPUAssignmentActive(active.devices, assignment)
		}
	}
	return active, nil
}

func (b *Backend) reconcileGPULeaseJournal(ctx context.Context, journal GPULeaseJournal, active activeGPULeases) error {
	if strings.TrimSpace(journal.InstanceID) == "" {
		return fmt.Errorf("gpu lease journal %s has no instance id", journal.Path)
	}
	if _, exists := active.instances[journal.InstanceID]; exists {
		return nil
	}
	restorable := restorableGPUAssignments(journal.Assignments, active.devices)
	if err := b.gpuDevices.Release(ctx, restorable); err != nil {
		return fmt.Errorf("restore orphaned GPU lease %s: %w", journal.InstanceID, err)
	}
	return removeFileDurably(journal.Path)
}

func markGPUAssignmentActive(active map[string]struct{}, assignment devices.GPUDevice) {
	if address := normalizeGPUAddress(assignment.PCIAddress); address != "" {
		active[address] = struct{}{}
	}
	for _, binding := range assignment.Bindings {
		if address := normalizeGPUAddress(binding.PCIAddress); address != "" {
			active[address] = struct{}{}
		}
	}
}

func restorableGPUAssignments(assignments []devices.GPUDevice, active map[string]struct{}) []devices.GPUDevice {
	result := make([]devices.GPUDevice, 0, len(assignments))
	for _, assignment := range assignments {
		if gpuAssignmentIsActive(assignment, active) {
			continue
		}
		result = append(result, assignment)
	}
	return result
}

func gpuAssignmentIsActive(assignment devices.GPUDevice, active map[string]struct{}) bool {
	if _, exists := active[normalizeGPUAddress(assignment.PCIAddress)]; exists {
		return true
	}
	for _, binding := range assignment.Bindings {
		if _, exists := active[normalizeGPUAddress(binding.PCIAddress)]; exists {
			return true
		}
	}
	return false
}

func normalizeGPUAddress(address string) string {
	return strings.ToLower(strings.TrimSpace(address))
}

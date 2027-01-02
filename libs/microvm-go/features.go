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

package microvm

type Features struct {
	Snapshot             bool
	Pause                bool
	Restore              bool
	Fork                 bool
	GPU                  bool
	PreparedTemplate     bool
	CPUAccounting        bool
	ScopeCheck           bool
	WritebackObservation bool
	MemoryReserve        bool
	FileAttributes       bool
	HostMountedDisks     bool
	DiskFreeze           bool
	MemoryKillEndsPod    bool
	Docker               bool
	ConfinementProof     bool
	IdentitySpan         uint32
}

type FeatureAvailability struct {
	Snapshots      bool
	TemplateClones bool
	GPUs           int
}

func (f Features) Available(machine FeatureAvailability) Features {
	available := f
	available.Snapshot = f.Snapshot && machine.Snapshots
	available.Restore = f.Restore && available.Snapshot
	available.Fork = f.Fork && available.Snapshot
	available.PreparedTemplate = f.PreparedTemplate && available.Snapshot && machine.TemplateClones
	available.GPU = f.GPU && machine.GPUs > 0
	return available
}

func RequireFeature(available bool, operation, feature string) error {
	if available {
		return nil
	}
	return Errorf(CodeUnsupported, operation, "this machine's hypervisor does not support %s", feature)
}

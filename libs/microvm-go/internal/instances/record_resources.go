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

package instances

import (
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

func convertAll[From, To any](items []From, convert func(From) To) []To {
	if items == nil {
		return nil
	}
	converted := make([]To, 0, len(items))
	for _, item := range items {
		converted = append(converted, convert(item))
	}
	return converted
}

func vmDisks(records []instancestore.Disk) []vmm.Disk {
	return convertAll(records, func(record instancestore.Disk) vmm.Disk {
		return vmm.Disk(record)
	})
}

func mountedVolumes(records []instancestore.MountedVolume) []volumes.MountedVolume {
	return convertAll(records, func(record instancestore.MountedVolume) volumes.MountedVolume {
		return volumes.MountedVolume(record)
	})
}

func mountedVolumeRecords(mounted []volumes.MountedVolume) []instancestore.MountedVolume {
	return convertAll(mounted, func(volume volumes.MountedVolume) instancestore.MountedVolume {
		return instancestore.MountedVolume(volume)
	})
}

func gpuAssignments(records []instancestore.GPUAssignment) []gpu.Assignment {
	return convertAll(records, func(record instancestore.GPUAssignment) gpu.Assignment {
		return gpu.Assignment(record)
	})
}

func gpuAssignmentRecords(assignments []gpu.Assignment) []instancestore.GPUAssignment {
	return convertAll(assignments, func(assignment gpu.Assignment) instancestore.GPUAssignment {
		return instancestore.GPUAssignment(assignment)
	})
}

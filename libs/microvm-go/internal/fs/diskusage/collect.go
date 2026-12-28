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

package diskusage

import (
	"fmt"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go/internal/fs/datadir"
)

type Breakdown struct {
	ImageCache        int64
	InstanceSnapshots int64
	Snapshots         int64
	GPUDrivers        int64
	TemplateSeeds     int64
	BuilderOverlays   int64
	BuilderState      int64
	EvictableImages   int64
}

type Support struct {
	TemplateSeeds   []string
	Builders        []string
	EvictableImages []string
}

func (b Breakdown) FixedSupportBytes() int64 {
	return b.ImageCache + b.InstanceSnapshots + b.Snapshots + b.GPUDrivers + b.BuilderOverlays
}

func (b Breakdown) ReclaimableBytes() int64 {
	return b.TemplateSeeds + b.BuilderState + b.EvictableImages
}

func Collect(paths datadir.Layout, support Support) (Breakdown, error) {
	images, err := sumMatchingFilesAllocatedBytes(paths.ImagesDir(), func(entry fs.DirEntry) bool {
		if entry.IsDir() {
			return false
		}
		return entry.Name() == datadir.ImageDiskName
	})
	if err != nil {
		return Breakdown{}, fmt.Errorf("measure image disks: %w", err)
	}

	ociCache, err := TreeAllocatedBytes(paths.SystemOCICache())
	if err != nil {
		return Breakdown{}, fmt.Errorf("measure OCI cache: %w", err)
	}

	instanceSnapshots, err := sumChildTreesAllocatedBytes(paths.InstancesDir(), paths.InstanceSnapshotsDir)
	if err != nil {
		return Breakdown{}, fmt.Errorf("measure instance standby snapshots: %w", err)
	}

	snapshots, err := TreeAllocatedBytes(paths.SnapshotsDir())
	if err != nil {
		return Breakdown{}, fmt.Errorf("measure snapshots: %w", err)
	}

	builderState, err := TreeAllocatedBytes(paths.SystemBuildersDir())
	if err != nil {
		return Breakdown{}, fmt.Errorf("measure organization builder state: %w", err)
	}

	gpuDrivers, err := TreeAllocatedBytes(paths.SystemGPUDriverDir())
	if err != nil {
		return Breakdown{}, fmt.Errorf("measure GPU driver disks: %w", err)
	}

	seedSnapshots := make(map[fileIdentity]struct{})
	var seedSnapshotBytes int64
	for _, seedID := range support.TemplateSeeds {
		allocated, err := sumTreeAllocatedBytesWithSeen(paths.InstanceSnapshotsDir(seedID), seedSnapshots)
		if err != nil {
			return Breakdown{}, fmt.Errorf("measure template seed snapshot: %w", err)
		}
		seedSnapshotBytes += allocated
	}

	imageCache := images + ociCache
	evictableImages := min(imageCache, FilesAllocatedBytes(support.EvictableImages))

	return Breakdown{
		ImageCache:        imageCache - evictableImages,
		InstanceSnapshots: max(0, instanceSnapshots-seedSnapshotBytes),
		Snapshots:         snapshots,
		GPUDrivers:        gpuDrivers,
		TemplateSeeds:     seedSnapshotBytes + FilesAllocatedBytes(writableDiskPaths(paths, support.TemplateSeeds)),
		BuilderOverlays:   FilesAllocatedBytes(writableDiskPaths(paths, support.Builders)),
		BuilderState:      builderState,
		EvictableImages:   evictableImages,
	}, nil
}

func writableDiskPaths(paths datadir.Layout, instanceIDs []string) []string {
	var disks []string
	for _, instanceID := range instanceIDs {
		disks = append(disks, paths.InstanceOverlay(instanceID), paths.InstanceDockerDisk(instanceID))
	}
	return disks
}

func FilesAllocatedBytes(files []string) int64 {
	seen := make(map[fileIdentity]struct{})
	var total int64
	for _, file := range files {
		total += allocatedBytesOnce(file, seen)
	}
	return total
}

func sumChildTreesAllocatedBytes(root string, childTree func(name string) string) (int64, error) {
	entries, err := os.ReadDir(root)
	if err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}
	var total int64
	seen := make(map[fileIdentity]struct{})
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		allocated, err := sumTreeAllocatedBytesWithSeen(childTree(entry.Name()), seen)
		if err != nil {
			return 0, err
		}
		total += allocated
	}
	return total, nil
}

func sumMatchingFilesAllocatedBytes(root string, match func(fs.DirEntry) bool) (int64, error) {
	var total int64
	seen := make(map[fileIdentity]struct{})
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			if os.IsNotExist(err) {
				return nil
			}
			return err
		}
		if match(entry) {
			total += allocatedBytesOnce(path, seen)
		}
		return nil
	})
	if err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}
	return total, nil
}

func TreeAllocatedBytes(root string) (int64, error) {
	return sumTreeAllocatedBytesWithSeen(root, make(map[fileIdentity]struct{}))
}

func sumTreeAllocatedBytesWithSeen(root string, seen map[fileIdentity]struct{}) (int64, error) {
	var total int64
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			if os.IsNotExist(err) {
				return nil
			}
			return err
		}
		total += allocatedBytesOnce(path, seen)
		return nil
	})
	if err != nil {
		if os.IsNotExist(err) {
			return 0, nil
		}
		return 0, err
	}
	return total, nil
}

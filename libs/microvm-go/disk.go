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

type ReclaimedDiskKind string

const (
	ReclaimedImage      ReclaimedDiskKind = "image"
	ReclaimedBuildCache ReclaimedDiskKind = "build_cache"
	ReclaimedTemplate   ReclaimedDiskKind = "template"
)

type ReclaimedDisk struct {
	Kind  ReclaimedDiskKind
	Item  string
	Bytes int64
}

type DiskCleanup struct {
	Reclaimed            []ReclaimedDisk
	ReclaimedBytes       int64
	FilesystemBytes      uint64
	AvailableBytesBefore uint64
	AvailableBytesAfter  uint64
}

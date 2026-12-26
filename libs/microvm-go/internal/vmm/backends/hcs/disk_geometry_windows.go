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
//
// Adapted from isolagent (https://github.com/kipinasoftware/isolagent),
// commit 95d6daca64d1199485b484bf447f733bf226322f, src/internal/vm/vhd.go,
// licensed under the Apache License, Version 2.0. Modified by Snapflow.

//go:build windows

package hcs

const (
	maximumCylinders  = 65535
	maximumHeads      = 16
	minimumHeads      = 4
	trackCylinders    = 1024
	geometryCylinders = 16
	geometryHeads     = 8
)

const (
	sectorsPerTrackSmall  = 17
	sectorsPerTrackMedium = 31
	sectorsPerTrackLarge  = 63
	sectorsPerTrackHuge   = 255
)

func diskGeometry(sectors int64) uint32 {
	sectors = min(sectors, maximumCylinders*maximumHeads*sectorsPerTrackHuge)
	track, heads := diskTrack(sectors)
	cylinders := sectors / track / heads
	return uint32(cylinders<<geometryCylinders | heads<<geometryHeads | track)
}

func diskTrack(sectors int64) (track, heads int64) {
	if sectors >= maximumCylinders*maximumHeads*sectorsPerTrackLarge {
		return sectorsPerTrackHuge, maximumHeads
	}
	tracks := sectors / sectorsPerTrackSmall
	heads = max((tracks+trackCylinders-1)/trackCylinders, minimumHeads)
	if tracks < heads*trackCylinders && heads <= maximumHeads {
		return sectorsPerTrackSmall, heads
	}
	if sectors/sectorsPerTrackMedium < maximumHeads*trackCylinders {
		return sectorsPerTrackMedium, maximumHeads
	}
	return sectorsPerTrackLarge, maximumHeads
}

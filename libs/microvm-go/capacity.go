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

const (
	AllAdmittable int64 = 0
	BytesPerMiB         = 1 << 20
	BytesPerGiB         = 1 << 30
)

type Allocation struct {
	CPUVCPUs  int64
	MemoryMiB int64
	DiskGiB   int64
	GPUCount  int64
}

type Capacity struct {
	Allocation
	VMMemoryOverheadMiB int64
	CPUGranularity      int64
}

type Offer struct {
	CPUVCPUs  int64
	MemoryGiB int64
	DiskGiB   int64
}

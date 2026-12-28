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

package guest

import "time"

type ContainerStats struct {
	Name             string `json:"name"`
	CPUUsageMicros   uint64 `json:"cpuUsageMicros"`
	MemoryBytes      uint64 `json:"memoryBytes"`
	MemoryLimitBytes uint64 `json:"memoryLimitBytes"`
	BlockReadBytes   uint64 `json:"blockReadBytes"`
	BlockWriteBytes  uint64 `json:"blockWriteBytes"`
	NetworkRxBytes   uint64 `json:"networkRxBytes"`
	NetworkTxBytes   uint64 `json:"networkTxBytes"`
	Pids             uint64 `json:"pids"`
}

type PodStats struct {
	SampledAt  time.Time        `json:"sampledAt"`
	Containers []ContainerStats `json:"containers"`
}

type ContainerRestartRequest struct {
	Container string `json:"container"`
}

func (r ContainerRestartRequest) Validate() error {
	return ValidateContainerName(r.Container)
}

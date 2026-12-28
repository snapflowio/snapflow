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

type GPU struct {
	UUID        string
	Name        string
	MemoryMiB   int64
	PCIAddress  string
	PCIDeviceID string
	IOMMUGroup  int
}

type GPUConnection string

const (
	GPUShared    GPUConnection = "shared"
	GPUDedicated GPUConnection = "dedicated"
)

type GPUCardState string

const (
	GPUCardFree        GPUCardState = "free"
	GPUCardRented      GPUCardState = "rented"
	GPUCardCleaning    GPUCardState = "cleaning"
	GPUCardQuarantined GPUCardState = "quarantined"
	GPUCardUnavailable GPUCardState = "unavailable"
)

type GPUOffering int

const (
	GPUOffered GPUOffering = iota
	GPULastChoice
	GPUWithheld
)

type GPUCard struct {
	ID                string
	PCIDeviceID       string
	UUID              string
	Name              string
	MemoryMiB         int64
	Connection        GPUConnection
	DrawsScreen       bool
	State             GPUCardState
	InstanceID        string
	HolderTakesScreen bool
	Reason            string
}

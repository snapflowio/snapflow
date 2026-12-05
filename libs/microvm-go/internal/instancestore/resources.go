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

package instancestore

type Disk struct {
	Path       string
	Readonly   bool
	Direct     bool
	Persistent bool
	Private    bool
	IOBps      int64
	IOBurstBps int64
}

type GPUAssignment struct {
	PCIAddress string       `json:"pciAddress"`
	SysfsPath  string       `json:"sysfsPath"`
	Model      string       `json:"model,omitempty"`
	IOMMUGroup int          `json:"iommuGroup"`
	Bindings   []GPUBinding `json:"bindings,omitempty"`
}

type GPUBinding struct {
	PCIAddress     string `json:"pciAddress"`
	OriginalDriver string `json:"originalDriver,omitempty"`
}

type NetworkAllocation struct {
	Slot            int
	Namespace       string
	MachineVeth     string
	TransitMachine  string
	TransitInstance string
	TAPDevice       string
	IP              string
	MAC             string
	Gateway         string
	Netmask         string
	DNS             string
}

type MountedVolume struct {
	VolumeID     string `json:"volumeId"`
	DiskPath     string `json:"diskPath"`
	MountPath    string `json:"mountPath"`
	Subpath      string `json:"subpath,omitempty"`
	ReadOnly     bool   `json:"readOnly"`
	Generation   uint64 `json:"generation"`
	FencingToken string `json:"fencingToken"`
}

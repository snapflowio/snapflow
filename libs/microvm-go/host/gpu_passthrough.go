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

package host

import "github.com/snapflowio/microvm-go"

const noIOMMUGroup = -1

func passthroughCapableCount(info microvm.GPUInventory, discovered []GPUDevice) int {
	capable := make(map[string]struct{}, len(discovered))
	for _, device := range discovered {
		if device.IOMMUGroup > noIOMMUGroup {
			capable[normalizePCIBusID(device.PCIAddress)] = struct{}{}
		}
	}
	count := 0
	for _, device := range info.Devices {
		if _, found := capable[normalizePCIBusID(device.PCIAddress)]; found {
			count++
		}
	}
	return count
}

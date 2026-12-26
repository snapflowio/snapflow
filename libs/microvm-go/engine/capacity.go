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

package engine

import (
	"errors"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/gpu"
)

func capacityProbe(
	detect func(claimedDiskBytes uint64) (admission.Resources, error),
	gpus func() (int64, error),
	offer microvm.Offer,
) func(claimedDiskBytes uint64) (admission.Resources, error) {
	return func(claimedDiskBytes uint64) (admission.Resources, error) {
		admittable, err := detect(claimedDiskBytes)
		if err != nil {
			return admission.Resources{}, fmt.Errorf("detect machine capacity: %w", err)
		}
		if admittable.GPUCount, err = gpus(); err != nil {
			return admission.Resources{}, fmt.Errorf("count listable GPUs: %w", err)
		}
		return offeredCapacity(admittable, offer)
	}
}

func offeredCapacity(admittable admission.Resources, offer microvm.Offer) (admission.Resources, error) {
	if offer.CPUVCPUs < microvm.AllAdmittable || offer.MemoryGiB < microvm.AllAdmittable || offer.DiskGiB < microvm.AllAdmittable {
		return admission.Resources{}, errors.New("offered capacity must not be negative")
	}
	admittable.CPUVCPUs = capped(admittable.CPUVCPUs, offer.CPUVCPUs)
	admittable.MemoryMiB = capped(admittable.MemoryMiB, admission.MemoryFootprintMiB(offer.MemoryGiB))
	admittable.DiskGiB = capped(admittable.DiskGiB, offer.DiskGiB)
	return admittable, nil
}

func capped(admittable, offered int64) int64 {
	if offered == microvm.AllAdmittable {
		return admittable
	}
	return min(admittable, offered)
}

func listableGPUs(gpus gpu.Manager) func() (int64, error) {
	return func() (int64, error) {
		cards, err := gpus.Cards()
		if err != nil {
			return 0, err
		}
		listable := int64(0)
		for _, card := range cards {
			if card.State != microvm.GPUCardQuarantined && card.State != microvm.GPUCardUnavailable {
				listable++
			}
		}
		return listable, nil
	}
}

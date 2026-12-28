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

package admission

import (
	"iter"
	"maps"
)

const milliPerVCPU = 1000

type tally struct {
	resources   Resources
	sharedMilli map[string]int64
}

func (c *Controller) newTally(claims ...Resources) tally {
	total := tally{sharedMilli: make(map[string]int64)}
	for _, claim := range claims {
		c.count(&total, claim)
	}
	return total
}

func (c *Controller) count(total *tally, claim Resources) {
	if claim.SharedMilliVCPUs > 0 {
		group := claim.ShareGroup
		if c.sharesAcrossGroups {
			group = ""
		}
		total.sharedMilli[group] += claim.SharedMilliVCPUs
	}
	claim.CPUVCPUs = c.wholeCores(claim.CPUVCPUs)
	claim.SharedMilliVCPUs, claim.ShareGroup = 0, ""
	total.resources = total.resources.add(claim)
}

func (c *Controller) sum(total tally) Resources {
	resources := total.resources
	for _, milli := range total.sharedMilli {
		resources.CPUVCPUs += c.wholeCores((milli + milliPerVCPU - 1) / milliPerVCPU)
	}
	return resources
}

func (c *Controller) wholeCores(vcpus int64) int64 {
	granularity := max(1, c.cpuGranularity)
	return (vcpus + granularity - 1) / granularity * granularity
}

func (c *Controller) claimedLocked(skipped ...iter.Seq[string]) tally {
	skip := make(map[string]struct{})
	for _, set := range skipped {
		for id := range set {
			skip[id] = struct{}{}
		}
	}
	total := c.newTally()
	for id := range c.claimIDsLocked() {
		if _, skipped := skip[id]; !skipped {
			c.count(&total, c.claimLocked(id))
		}
	}
	return total
}

func (c *Controller) claimIDsLocked() iter.Seq[string] {
	return func(yield func(string) bool) {
		for id := range c.committed {
			if !yield(id) {
				return
			}
		}
		for id := range c.pending {
			if _, committed := c.committed[id]; !committed && !yield(id) {
				return
			}
		}
	}
}

func (c *Controller) addedTo(used tally, claims ...Resources) Resources {
	total := tally{resources: used.resources, sharedMilli: maps.Clone(used.sharedMilli)}
	for _, claim := range claims {
		c.count(&total, claim)
	}
	return c.sum(total).subtract(c.sum(used))
}

func (c *Controller) checkLocked(used tally, held Resources, wanted ...Resources) error {
	return validateAgainstCapacity(c.capacity, c.sum(used), c.addedTo(used, held), c.addedTo(used, wanted...))
}

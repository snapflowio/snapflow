// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package scopes

import (
	"cmp"
	"fmt"
	"math"
	"slices"

	"github.com/snapflowio/microvm-go/internal/jail/topology"
)

const milliPerCPU = 1000

type corePool struct {
	unit            string
	guaranteedMilli uint64
	cpus            []int
}

type coreRequest struct {
	cores     [][]int
	held      map[int]bool
	pools     []corePool
	dedicated int
	offered   int
}

type corePlan struct {
	dedicated []int
	pools     []corePool
}

type freeCores struct {
	cores       [][]int
	granularity int
}

func (free *freeCores) take(cpus int, allowed func(core []int) bool) []int {
	limit := wholeCoreCPUs(cpus, free.granularity)
	var taken []int
	free.cores = slices.DeleteFunc(free.cores, func(core []int) bool {
		if len(taken) >= cpus || len(taken)+len(core) > limit || !allowed(core) {
			return false
		}
		taken = append(taken, core...)
		return true
	})
	return taken
}

func wholeCoreCPUs(cpus, granularity int) int {
	return (cpus + granularity - 1) / granularity * granularity
}

func (pool corePool) required(granularity int) int {
	return wholeCoreCPUs(int((pool.guaranteedMilli+milliPerCPU-1)/milliPerCPU), granularity)
}

func planCores(request coreRequest) (corePlan, error) {
	free := &freeCores{
		cores: slices.DeleteFunc(slices.Clone(request.cores), func(core []int) bool {
			return slices.ContainsFunc(core, func(cpu int) bool { return request.held[cpu] })
		}),
		granularity: topology.ThreadsPerCore(request.cores),
	}
	dedicated := free.takeDedicated(request.dedicated, request.pools)
	if len(dedicated) < request.dedicated {
		return corePlan{}, fmt.Errorf("no free physical cores for %d vCPUs", request.dedicated)
	}
	pools := make([]corePool, 0, len(request.pools))
	for _, pool := range request.pools {
		kept := free.take(pool.required(free.granularity), func(core []int) bool { return slices.Contains(pool.cpus, core[0]) })
		pools = append(pools, corePool{unit: pool.unit, guaranteedMilli: pool.guaranteedMilli, cpus: kept})
	}
	for index := range pools {
		pool := &pools[index]
		missing := pool.required(free.granularity) - len(pool.cpus)
		added := free.take(missing, func([]int) bool { return true })
		if len(added) < missing {
			return corePlan{}, fmt.Errorf("no free physical cores for the %d mCPU that %s guarantees", pool.guaranteedMilli, pool.unit)
		}
		pool.cpus = append(pool.cpus, added...)
	}
	free.spread(pools, request.spare(len(dedicated), pools))
	return corePlan{dedicated: dedicated, pools: pools}, nil
}

func (request coreRequest) spare(dedicated int, pools []corePool) int {
	if request.offered == 0 {
		return math.MaxInt
	}
	used := len(request.held) + dedicated
	for _, pool := range pools {
		used += len(pool.cpus)
	}
	return request.offered - used
}

func (free *freeCores) takeDedicated(cpus int, pools []corePool) []int {
	owners := make(map[int]int)
	surplus := make([]int, len(pools))
	for index, pool := range pools {
		surplus[index] = len(pool.cpus) - pool.required(free.granularity)
		for _, cpu := range pool.cpus {
			owners[cpu] = index
		}
	}
	taken := free.take(cpus, func(core []int) bool {
		_, owned := owners[core[0]]
		return !owned
	})
	return append(taken, free.take(cpus-len(taken), func(core []int) bool {
		owner, owned := owners[core[0]]
		if !owned || surplus[owner] < len(core) {
			return false
		}
		surplus[owner] -= len(core)
		return true
	})...)
}

func (free *freeCores) spread(pools []corePool, spare int) {
	if len(pools) == 0 {
		return
	}
	for _, core := range free.cores {
		if spare < len(core) {
			return
		}
		spare -= len(core)
		busiest := slices.IndexFunc(pools, func(pool corePool) bool {
			return !slices.ContainsFunc(pools, func(other corePool) bool { return comparePressure(other, pool) > 0 })
		})
		pools[busiest].cpus = append(pools[busiest].cpus, core...)
	}
}

func comparePressure(left, right corePool) int {
	return cmp.Compare(
		left.guaranteedMilli*uint64(len(right.cpus)),
		right.guaranteedMilli*uint64(len(left.cpus)),
	)
}

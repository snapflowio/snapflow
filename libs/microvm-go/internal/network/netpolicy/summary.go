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

package netpolicy

import (
	"net/netip"

	"github.com/snapflowio/microvm-go"
)

func SummarizeEndpoints(endpoints []Endpoint) microvm.EndpointSummary {
	ports := make(map[netip.Addr]int)
	destinations := make(map[uint16]int)
	for _, endpoint := range endpoints {
		ports[endpoint.Address]++
		if endpoint.Port != HTTPPort && endpoint.Port != HTTPSPort {
			destinations[endpoint.Port]++
		}
	}
	return microvm.EndpointSummary{
		Endpoints:              len(endpoints),
		Destinations:           len(ports),
		MaxDestinationsPerPort: largest(destinations),
		MaxPortsPerDestination: largest(ports),
	}
}

func largest[K comparable](counts map[K]int) int {
	most := 0
	for _, count := range counts {
		most = max(most, count)
	}
	return most
}

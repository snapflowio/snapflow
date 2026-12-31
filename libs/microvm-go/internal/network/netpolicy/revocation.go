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
	"slices"
)

type Revocation struct {
	Sandbox   Sandbox
	Resolved  bool
	Withdrawn []netip.Prefix
}

func (revocation Revocation) Admits(destination netip.Addr, protocol uint8, port uint16) bool {
	sandbox := revocation.Sandbox
	switch {
	case sandbox.Policy.BlockAll:
		return false
	case destination == sandbox.TransitMachine && revocation.admitsMachine(protocol, port):
		return true
	case slices.Contains(sandbox.Peers, destination):
		return true
	case sandbox.Denies(destination, protocol, port), slices.Contains(sandbox.PoolAddresses, destination):
		return false
	case containedIn(sandbox.Policy.Allowed, destination):
		return true
	case sandbox.Policy.Restricted:
		return !revocation.Resolved && !containedIn(revocation.Withdrawn, destination) &&
			!slices.Contains(sandbox.Policy.WithdrawnResolved, destination)
	}
	return len(sandbox.Policy.Allowed) == 0
}

func (revocation Revocation) admitsMachine(protocol uint8, port uint16) bool {
	sandbox := revocation.Sandbox
	if protocol == ProtocolTCP && slices.Contains(sandbox.ServicePorts, port) {
		return true
	}
	return sandbox.ResolverPort != 0 && port == sandbox.ResolverPort && (protocol == ProtocolTCP || protocol == ProtocolUDP)
}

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
	"net"
	"net/netip"
	"slices"
	"time"
)

const (
	ProtocolICMP = uint8(1)
	ProtocolTCP  = uint8(6)
	ProtocolUDP  = uint8(17)
)

type Egress struct {
	BlockAll          bool
	Allowed           []netip.Prefix
	Restricted        bool
	ResetResolved     bool
	WithdrawnResolved []netip.Addr
}

type Sandbox struct {
	TAP            string
	Uplink         string
	GuestMAC       net.HardwareAddr
	GuestIP        netip.Addr
	TransitIP      netip.Addr
	Denied         []netip.Prefix
	WebOnly        []netip.Addr
	Peers          []netip.Addr
	Policy         Egress
	ServicePorts   []uint16
	Gateway        netip.Addr
	TransitMachine netip.Addr
	Limits         Limits
	PoolAddresses  []netip.Addr
	ResolverPort   uint16
	StratumQueue   *uint16
	Resolvers      []netip.Addr
}

func (sandbox Sandbox) Denies(destination netip.Addr, protocol uint8, port uint16) bool {
	if slices.Contains(sandbox.WebOnly, destination) && (protocol != ProtocolTCP || !slices.Contains(WebPorts(), port)) {
		return true
	}
	return containedIn(sandbox.Denied, destination)
}

func (sandbox Sandbox) ReachableServicePorts() []uint16 {
	if sandbox.Policy.BlockAll {
		return nil
	}
	return sandbox.ServicePorts
}

type ResolvedAddress struct {
	Address netip.Addr
	Timeout time.Duration
}

type Endpoint struct {
	Address netip.Addr
	Port    uint16
}

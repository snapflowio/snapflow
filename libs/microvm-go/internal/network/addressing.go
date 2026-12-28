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

package network

import (
	"encoding/binary"
	"fmt"
	"net/netip"
	"strconv"
)

const (
	GuestIP         = "10.0.0.2"
	GatewayIP       = "10.0.0.1"
	GuestNetmask    = "255.255.255.252"
	GuestMAC        = "06:00:0a:00:00:02"
	GatewayMAC      = "06:00:0a:00:00:01"
	TAPName         = "tap0"
	GuestPrefixBits = 30

	VethPrefix       = "sfh"
	NamespacePrefix  = "sf-"
	namespaceUplink  = "uplink"
	defaultResolver  = "1.1.1.1"
	googleResolver   = "8.8.8.8"
	quad9Resolver    = "9.9.9.9"
	defaultTransit   = "100.79.0.0/16"
	transitPairBits  = 31
	slotBase         = 16
	ipv4Bits         = 32
	addressesPerSlot = 2
)

func upstreamResolverAddresses() []string {
	return []string{defaultResolver, googleResolver, quad9Resolver}
}

func SlotCapacity() int {
	return slotCapacity(netip.MustParsePrefix(defaultTransit).Masked())
}

func slotName(prefix string, slot int) string {
	return prefix + strconv.FormatInt(int64(slot), slotBase)
}

func allocationFor(namespaces string, slot int, transit netip.Prefix, dns string) (Allocation, error) {
	machine, instance, err := transitPair(transit, slot)
	if err != nil {
		return Allocation{}, err
	}
	return Allocation{
		Slot:            slot,
		Namespace:       slotName(namespaces, slot),
		MachineVeth:     slotName(VethPrefix, slot),
		TransitMachine:  machine.String(),
		TransitInstance: instance.String(),
		TAPDevice:       TAPName,
		IP:              GuestIP,
		MAC:             GuestMAC,
		Gateway:         GatewayIP,
		Netmask:         GuestNetmask,
		DNS:             dns,
	}, nil
}

func transitPair(transit netip.Prefix, slot int) (netip.Addr, netip.Addr, error) {
	if slot < 0 || slot >= slotCapacity(transit) {
		return netip.Addr{}, netip.Addr{}, fmt.Errorf("transit slot %d is outside %s", slot, transit)
	}
	base := transit.Masked().Addr().As4()
	var machine [4]byte
	binary.BigEndian.PutUint32(machine[:], binary.BigEndian.Uint32(base[:])+uint32(slot*addressesPerSlot))
	address := netip.AddrFrom4(machine)
	return address, address.Next(), nil
}

func slotCapacity(transit netip.Prefix) int {
	if !transit.Addr().Is4() || transit.Bits() > transitPairBits {
		return 0
	}
	return 1 << (ipv4Bits - transit.Bits() - 1)
}

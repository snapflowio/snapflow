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

//go:build linux

package nftrules

import (
	"encoding/binary"
	"net/netip"
	"slices"

	"github.com/google/nftables"
	"github.com/google/nftables/expr"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"golang.org/x/sys/unix"
)

const (
	CounterPeerTraffic = "peer_traffic"

	setPeerAddresses          = "peer_addresses"
	mapEnvironmentOfAddress   = "environment_of_address"
	setEnvironmentAddresses   = "environment_addresses"
	environmentSourceRegister = 2
	environmentNumberBytes    = 4
)

func peerMatch(addressOffset uint32) []expr.Any {
	return []expr.Any{
		&expr.Payload{DestRegister: matchRegister, Base: expr.PayloadBaseNetworkHeader, Offset: addressOffset, Len: ipv4AddressBytes},
		setLookup(matchRegister, setPeerAddresses),
	}
}

func addPeerSet(batch *rulesetBatch, table *nftables.Table, peers []netip.Addr) {
	batch.addObject(&nftables.CounterObj{Table: table, Name: CounterPeerTraffic})
	set := batch.addSet(&nftables.Set{Table: table, Name: setPeerAddresses, KeyType: nftables.TypeIPAddr}, nil)
	batch.replaceSetElements(set, addressElements(peers))
}

func addPeerForwardRules(batch *rulesetBatch, table *nftables.Table, chain *nftables.Chain, instance netpolicy.Sandbox) {
	batch.addRule(rule(table, chain,
		interfaceMatch(expr.MetaKeyIIFNAME, instance.Uplink, expr.CmpOpEq),
		interfaceMatch(expr.MetaKeyOIFNAME, instance.TAP, expr.CmpOpEq),
		peerMatch(ipv4SourceOffset), verdict(countInto(CounterPeerTraffic)), verdict(accept())))
	toPeer := slices.Concat(interfaceMatch(expr.MetaKeyIIFNAME, instance.TAP, expr.CmpOpEq), peerMatch(ipv4DestinationOffset))
	if instance.Limits.Enforce {
		addConnectionLimits(batch, table, chain, instance.Limits, toPeer)
	}
	batch.addRule(rule(table, chain, toPeer, verdict(countInto(CounterPeerTraffic)), verdict(accept())))
}

func addPeerTranslation(batch *rulesetBatch, table *nftables.Table, chain *nftables.Chain, instance netpolicy.Sandbox) {
	guestIP := instance.GuestIP.As4()
	batch.addRule(rule(table, chain,
		interfaceMatch(expr.MetaKeyIIFNAME, instance.Uplink, expr.CmpOpEq),
		peerMatch(ipv4SourceOffset),
		addressMatch(ipv4DestinationOffset, hostPrefix(instance.TransitIP), expr.CmpOpEq),
		[]expr.Any{
			&expr.Immediate{Register: natRegisterAddress, Data: guestIP[:]},
			&expr.NAT{Type: expr.NATTypeDestNAT, Family: unix.NFPROTO_IPV4, RegAddrMin: natRegisterAddress},
		}))
}

func addEnvironmentSets(batch *rulesetBatch, table *nftables.Table, environments [][]netip.Addr) {
	numbers := batch.addSet(&nftables.Set{
		Table: table, Name: mapEnvironmentOfAddress, IsMap: true, KeyType: nftables.TypeIPAddr, DataType: nftables.TypeMark,
	}, nil)
	addresses := batch.addSet(&nftables.Set{
		Table: table, Name: setEnvironmentAddresses, Concatenation: true,
		KeyType: nftables.MustConcatSetType(nftables.TypeMark, nftables.TypeIPAddr),
	}, nil)
	var numberElements, pairElements []nftables.SetElement
	for index, members := range environments {
		number := binary.NativeEndian.AppendUint32(make([]byte, 0, environmentNumberBytes), uint32(index+1))
		for _, element := range addressElements(members) {
			numberElements = append(numberElements, nftables.SetElement{Key: element.Key, Val: number})
			pairElements = append(pairElements, nftables.SetElement{Key: slices.Concat(number, element.Key)})
		}
	}
	batch.replaceSetElements(numbers, numberElements)
	batch.replaceSetElements(addresses, pairElements)
}

func sameEnvironmentMatch() []expr.Any {
	return []expr.Any{
		&expr.Payload{DestRegister: environmentSourceRegister, Base: expr.PayloadBaseNetworkHeader, Offset: ipv4SourceOffset, Len: ipv4AddressBytes},
		&expr.Lookup{SourceRegister: environmentSourceRegister, DestRegister: matchRegister, IsDestRegSet: true, SetName: mapEnvironmentOfAddress},
		&expr.Payload{DestRegister: concatPortRegister, Base: expr.PayloadBaseNetworkHeader, Offset: ipv4DestinationOffset, Len: ipv4AddressBytes},
		setLookup(matchRegister, setEnvironmentAddresses),
	}
}

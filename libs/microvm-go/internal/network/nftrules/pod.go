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
	"fmt"
	"net/netip"

	"github.com/google/nftables"
	"github.com/google/nftables/expr"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"golang.org/x/sys/unix"
)

const (
	podTableName       = "snapflow_pod"
	ctStatusTranslated = 1 << 5
)

type Pod struct {
	Bridge  string
	Uplink  string
	Subnet  netip.Prefix
	Gateway netip.Addr
	GuestIP netip.Addr
	Ports   []PodPort
}

type PodPort struct {
	Protocol  byte
	GuestPort uint16
	Target    netip.AddrPort
}

func ApplyPod(pod Pod) error {
	batch, err := newRulesetBatch(machineNamespace)
	if err != nil {
		return err
	}
	table := batch.addTable(&nftables.Table{Name: podTableName, Family: nftables.TableFamilyIPv4})
	addPodInputRules(batch, table, pod)
	addPodForwardRules(batch, table, pod)
	addPodPortTranslation(batch, table, pod)
	addPodSourceTranslation(batch, table, pod)
	if err := batch.flush(); err != nil {
		return fmt.Errorf("commit pod network rules: %w", err)
	}
	return nil
}

func addPodInputRules(batch *rulesetBatch, table *nftables.Table, pod Pod) {
	chain := batch.addChain(&nftables.Chain{
		Name: inputChainName, Table: table, Type: nftables.ChainTypeFilter,
		Hooknum: nftables.ChainHookInput, Priority: nftables.ChainPriorityFilter,
	})
	fromPod := interfaceMatch(expr.MetaKeyIIFNAME, pod.Bridge, expr.CmpOpEq)
	toResolver := addressMatch(ipv4DestinationOffset, hostPrefix(pod.Gateway), expr.CmpOpEq)
	for _, protocol := range []byte{unix.IPPROTO_TCP, unix.IPPROTO_UDP} {
		batch.addRule(rule(table, chain, fromPod, toResolver, portMatch(protocol, netpolicy.SinglePort(netpolicy.DNSPort)), verdict(accept())))
	}
	batch.addRule(rule(table, chain, fromPod, establishedMatch(), verdict(accept())))
	batch.addRule(rule(table, chain, fromPod, verdict(drop())))
}

func addPodForwardRules(batch *rulesetBatch, table *nftables.Table, pod Pod) {
	chain := batch.addChain(&nftables.Chain{
		Name: forwardChainName, Table: table, Type: nftables.ChainTypeFilter,
		Hooknum: nftables.ChainHookForward, Priority: nftables.ChainPriorityFilter,
	})
	batch.addRule(rule(table, chain,
		interfaceMatch(expr.MetaKeyIIFNAME, pod.Uplink, expr.CmpOpEq),
		interfaceMatch(expr.MetaKeyOIFNAME, pod.Bridge, expr.CmpOpEq),
		newConnectionMatch(), translatedMatch(expr.CmpOpEq), verdict(drop())))
}

func addPodPortTranslation(batch *rulesetBatch, table *nftables.Table, pod Pod) {
	chain := batch.addChain(&nftables.Chain{
		Name: preroutingChain, Table: table, Type: nftables.ChainTypeNAT,
		Hooknum: nftables.ChainHookPrerouting, Priority: nftables.ChainPriorityNATDest,
	})
	for _, port := range pod.Ports {
		target := port.Target.Addr().As4()
		batch.addRule(rule(table, chain,
			addressMatch(ipv4DestinationOffset, hostPrefix(pod.GuestIP), expr.CmpOpEq),
			portMatch(port.Protocol, netpolicy.SinglePort(port.GuestPort)),
			[]expr.Any{
				&expr.Immediate{Register: natRegisterAddress, Data: target[:]},
				&expr.Immediate{Register: natPortRegister, Data: uint16Bytes(port.Target.Port())},
				&expr.NAT{
					Type: expr.NATTypeDestNAT, Family: unix.NFPROTO_IPV4,
					RegAddrMin: natRegisterAddress, RegProtoMin: natPortRegister,
				},
			}))
	}
}

func addPodSourceTranslation(batch *rulesetBatch, table *nftables.Table, pod Pod) {
	chain := batch.addChain(&nftables.Chain{
		Name: postroutingChain, Table: table, Type: nftables.ChainTypeNAT,
		Hooknum: nftables.ChainHookPostrouting, Priority: nftables.ChainPriorityNATSource,
	})
	fromPod := addressMatch(ipv4SourceOffset, pod.Subnet, expr.CmpOpEq)
	batch.addRule(rule(table, chain, interfaceMatch(expr.MetaKeyOIFNAME, pod.Uplink, expr.CmpOpEq), fromPod, verdict(&expr.Masq{})))
	batch.addRule(rule(table, chain,
		interfaceMatch(expr.MetaKeyOIFNAME, pod.Bridge, expr.CmpOpEq), fromPod,
		translatedMatch(expr.CmpOpNeq), verdict(&expr.Masq{})))
}

func translatedMatch(operation expr.CmpOp) []expr.Any {
	return maskedMatch(&expr.Ct{Register: matchRegister, Key: expr.CtKeySTATUS}, ctStatusTranslated, operation, 0)
}

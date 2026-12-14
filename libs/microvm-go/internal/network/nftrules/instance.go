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

package nftrules

import (
	"errors"
	"fmt"
	"net"
	"net/netip"

	"github.com/google/nftables"
	"github.com/google/nftables/expr"
	"golang.org/x/sys/unix"
)

const (
	instanceTableName  = "snapflow"
	ingressTableName   = "snapflow_ingress"
	ingressChainName   = "spoofing"
	inputChainName     = "input"
	outputChainName    = "output"
	forwardChainName   = "forward"
	preroutingChain    = "prerouting"
	postroutingChain   = "postrouting"
	loopbackInterface  = "lo"
	ingressPriority    = nftables.ChainPriority(-500)
	natRegisterAddress = 1

	CounterInternetEgress  = "internet_egress"
	CounterInternetIngress = "internet_ingress"
	CounterMachineEgress   = "machine_egress"
	CounterMachineIngress  = "machine_ingress"
)

func Counters() []string {
	return []string{CounterInternetEgress, CounterInternetIngress, CounterMachineEgress, CounterMachineIngress}
}

var ErrInvalidInstance = errors.New("invalid instance network rules")

type Policy struct {
	BlockAll          bool
	Allowed           []netip.Prefix
	Restricted        bool
	ResetResolved     bool
	WithdrawnResolved []netip.Addr
}

type Instance struct {
	TAP            string
	Uplink         string
	GuestMAC       net.HardwareAddr
	GuestIP        netip.Addr
	TransitIP      netip.Addr
	Denied         []netip.Prefix
	Peers          []netip.Addr
	Policy         Policy
	ServicePorts   []uint16
	Gateway        netip.Addr
	TransitMachine netip.Addr
	Limits         Limits
	PoolAddresses  []netip.Addr
	ResolverPort   uint16
	StratumQueue   *uint16
	Resolvers      []netip.Addr
}

func (instance Instance) validate() error {
	switch {
	case instance.TAP == "" || instance.Uplink == "":
		return fmt.Errorf("%w: TAP and uplink interfaces are required", ErrInvalidInstance)
	case len(instance.GuestMAC) != etherAddressBytes:
		return fmt.Errorf("%w: guest MAC %q", ErrInvalidInstance, instance.GuestMAC)
	case (len(instance.ServicePorts) > 0 || instance.ResolverPort != 0) && (!instance.Gateway.Is4() || !instance.TransitMachine.Is4()):
		return fmt.Errorf("%w: machine services need the gateway and machine transit addresses", ErrInvalidInstance)
	case !instance.GuestIP.Is4() || !instance.TransitIP.Is4():
		return fmt.Errorf("%w: guest and transit addresses must be IPv4", ErrInvalidInstance)
	}
	return nil
}

func (instance Instance) reachablePeers() []netip.Addr {
	if instance.Policy.BlockAll {
		return nil
	}
	return instance.Peers
}

func (instance Instance) reachableServicePorts() []uint16 {
	if instance.Policy.BlockAll {
		return nil
	}
	return instance.ServicePorts
}

func ApplyInstance(namespaceFd int, instance Instance) error {
	if err := instance.validate(); err != nil {
		return err
	}
	batch, err := newRulesetBatch(namespaceFd)
	if err != nil {
		return err
	}
	addIngressRules(batch, instance)
	addFilterRules(batch, instance)
	if err := batch.flush(); err != nil {
		return fmt.Errorf("commit instance network rules: %w", err)
	}
	return nil
}

func addIngressRules(batch *rulesetBatch, instance Instance) {
	table := batch.addTable(&nftables.Table{Name: ingressTableName, Family: nftables.TableFamilyNetdev})
	dropPolicy := nftables.ChainPolicyDrop
	chain := batch.addChain(&nftables.Chain{
		Name: ingressChainName, Table: table, Type: nftables.ChainTypeFilter,
		Hooknum: nftables.ChainHookIngress, Priority: nftables.ChainPriorityRef(ingressPriority),
		Device: instance.TAP, Policy: &dropPolicy,
	})
	batch.flushChain(chain)
	addPacketLimit(batch, table, chain, instance.Limits)
	guestIP := instance.GuestIP.As4()
	batch.addRule(rule(table, chain,
		etherSourceMatch(instance.GuestMAC), etherTypeMatch(etherTypeIPv4),
		networkHeaderMatch(ipv4SourceOffset, ipv4AddressBytes, guestIP[:]), verdict(accept())))
	batch.addRule(rule(table, chain,
		etherSourceMatch(instance.GuestMAC), etherTypeMatch(etherTypeARP),
		networkHeaderMatch(arpSenderMACOffset, etherAddressBytes, instance.GuestMAC),
		networkHeaderMatch(arpSenderIPOffset, ipv4AddressBytes, guestIP[:]), verdict(accept())))
}

func addFilterRules(batch *rulesetBatch, instance Instance) {
	table := batch.addTable(&nftables.Table{Name: instanceTableName, Family: nftables.TableFamilyIPv4})
	for _, name := range InstanceCounters() {
		batch.addObject(&nftables.CounterObj{Table: table, Name: name})
	}
	addGuardSets(batch, table, addressElements(instance.PoolAddresses), addressElements(instance.Resolvers))
	addResolvedAllowedSet(batch, table, instance.Policy)
	dropPolicy := nftables.ChainPolicyDrop
	acceptPolicy := nftables.ChainPolicyAccept
	filter := func(name string, hook *nftables.ChainHook, policy *nftables.ChainPolicy) *nftables.Chain {
		chain := batch.addChain(&nftables.Chain{
			Name: name, Table: table, Type: nftables.ChainTypeFilter,
			Hooknum: hook, Priority: nftables.ChainPriorityFilter, Policy: policy,
		})
		batch.flushChain(chain)
		return chain
	}
	nat := func(name string, hook *nftables.ChainHook, priority *nftables.ChainPriority) *nftables.Chain {
		chain := batch.addChain(&nftables.Chain{
			Name: name, Table: table, Type: nftables.ChainTypeNAT, Hooknum: hook, Priority: priority,
		})
		batch.flushChain(chain)
		return chain
	}
	addInputRules(batch, table, filter(inputChainName, nftables.ChainHookInput, &dropPolicy), instance)
	addOutputRules(batch, table, filter(outputChainName, nftables.ChainHookOutput, &acceptPolicy), instance)
	forward := filter(forwardChainName, nftables.ChainHookForward, &dropPolicy)
	prerouting := nat(preroutingChain, nftables.ChainHookPrerouting, nftables.ChainPriorityNATDest)
	addForwardRules(batch, table, forward, prerouting, instance)
	addPeerTranslation(batch, table, prerouting, instance)
	addSourceTranslation(batch, table, nat(postroutingChain, nftables.ChainHookPostrouting, nftables.ChainPriorityNATSource), instance)
}

func addInputRules(batch *rulesetBatch, table *nftables.Table, chain *nftables.Chain, instance Instance) {
	batch.addRule(rule(table, chain, interfaceMatch(expr.MetaKeyIIFNAME, loopbackInterface, expr.CmpOpEq), verdict(accept())))
	batch.addRule(rule(table, chain,
		interfaceMatch(expr.MetaKeyIIFNAME, instance.TAP, expr.CmpOpEq), establishedMatch(),
		verdict(countInto(CounterMachineEgress)), verdict(accept())))
}

func addOutputRules(batch *rulesetBatch, table *nftables.Table, chain *nftables.Chain, instance Instance) {
	batch.addRule(rule(table, chain,
		interfaceMatch(expr.MetaKeyOIFNAME, instance.TAP, expr.CmpOpEq),
		verdict(countInto(CounterMachineIngress)), verdict(accept())))
}

func addForwardRules(batch *rulesetBatch, table *nftables.Table, chain, prerouting *nftables.Chain, instance Instance) {
	toGuest := interfaceMatch(expr.MetaKeyOIFNAME, instance.TAP, expr.CmpOpEq)
	egress := []expr.Any{countInto(CounterInternetEgress), accept()}
	addEstablishedEgress(batch, table, chain, instance)
	for _, peer := range instance.reachablePeers() {
		batch.addRule(rule(table, chain,
			interfaceMatch(expr.MetaKeyIIFNAME, instance.Uplink, expr.CmpOpEq),
			addressMatch(ipv4SourceOffset, hostPrefix(peer), expr.CmpOpEq),
			toGuest, verdict(countInto(CounterInternetIngress)), verdict(accept())))
	}
	batch.addRule(rule(table, chain, interfaceMatch(expr.MetaKeyIIFNAME, instance.TAP, expr.CmpOpNeq), verdict(drop())))
	addTrackingRules(batch, table, chain, instance)
	if instance.Policy.BlockAll {
		batch.addRule(rule(table, chain, verdict(drop())))
		return
	}
	for _, port := range instance.ServicePorts {
		batch.addRule(rule(table, chain,
			addressMatch(ipv4DestinationOffset, hostPrefix(instance.TransitMachine), expr.CmpOpEq),
			portMatch(unix.IPPROTO_TCP, singlePort(port)), egress))
	}
	addResolverRules(batch, table, chain, prerouting, instance)
	for _, peer := range instance.Peers {
		batch.addRule(rule(table, chain, addressMatch(ipv4DestinationOffset, hostPrefix(peer), expr.CmpOpEq), egress))
	}
	for _, prefix := range instance.Denied {
		batch.addRule(rule(table, chain, addressMatch(ipv4DestinationOffset, prefix, expr.CmpOpEq), verdict(drop())))
	}
	addBlockRules(batch, table, chain)
	for _, port := range blockedTCPPorts() {
		batch.addRule(rule(table, chain, portMatch(unix.IPPROTO_TCP, port), verdict(drop())))
	}
	for _, port := range blockedUDPPorts() {
		batch.addRule(rule(table, chain, portMatch(unix.IPPROTO_UDP, port), []expr.Any{countInto(CounterReflectionBlocked), drop()}))
	}
	for _, prefix := range instance.Policy.Allowed {
		batch.addRule(rule(table, chain, addressMatch(ipv4DestinationOffset, prefix, expr.CmpOpEq), egress))
	}
	if instance.Policy.Restricted {
		batch.addRule(rule(table, chain, resolvedAllowedMatch(), egress))
	}
	if !instance.Policy.Restricted && len(instance.Policy.Allowed) == 0 {
		batch.addRule(rule(table, chain, egress))
	}
}

func addPeerTranslation(batch *rulesetBatch, table *nftables.Table, chain *nftables.Chain, instance Instance) {
	guestIP := instance.GuestIP.As4()
	machineTransit := instance.TransitMachine.As4()
	for _, port := range instance.reachableServicePorts() {
		batch.addRule(rule(table, chain,
			interfaceMatch(expr.MetaKeyIIFNAME, instance.TAP, expr.CmpOpEq),
			addressMatch(ipv4DestinationOffset, hostPrefix(instance.Gateway), expr.CmpOpEq),
			portMatch(unix.IPPROTO_TCP, singlePort(port)),
			[]expr.Any{
				&expr.Immediate{Register: natRegisterAddress, Data: machineTransit[:]},
				&expr.NAT{Type: expr.NATTypeDestNAT, Family: unix.NFPROTO_IPV4, RegAddrMin: natRegisterAddress},
			}))
	}
	for _, peer := range instance.reachablePeers() {
		batch.addRule(rule(table, chain,
			interfaceMatch(expr.MetaKeyIIFNAME, instance.Uplink, expr.CmpOpEq),
			addressMatch(ipv4SourceOffset, hostPrefix(peer), expr.CmpOpEq),
			addressMatch(ipv4DestinationOffset, hostPrefix(instance.TransitIP), expr.CmpOpEq),
			[]expr.Any{
				&expr.Immediate{Register: natRegisterAddress, Data: guestIP[:]},
				&expr.NAT{Type: expr.NATTypeDestNAT, Family: unix.NFPROTO_IPV4, RegAddrMin: natRegisterAddress},
			}))
	}
}

func addSourceTranslation(batch *rulesetBatch, table *nftables.Table, chain *nftables.Chain, instance Instance) {
	transitIP := instance.TransitIP.As4()
	batch.addRule(rule(table, chain,
		interfaceMatch(expr.MetaKeyOIFNAME, instance.Uplink, expr.CmpOpEq),
		addressMatch(ipv4SourceOffset, hostPrefix(instance.GuestIP), expr.CmpOpEq),
		[]expr.Any{
			&expr.Immediate{Register: natRegisterAddress, Data: transitIP[:]},
			&expr.NAT{Type: expr.NATTypeSourceNAT, Family: unix.NFPROTO_IPV4, RegAddrMin: natRegisterAddress},
		}))
}

type CounterReading struct {
	Bytes   uint64
	Packets uint64
}

func ReadInstanceCounters(namespaceFd int) (map[string]CounterReading, error) {
	batch, err := newRulesetBatch(namespaceFd)
	if err != nil {
		return nil, err
	}
	totals := make(map[string]CounterReading)
	for _, table := range []*nftables.Table{
		{Name: instanceTableName, Family: nftables.TableFamilyIPv4},
		{Name: ingressTableName, Family: nftables.TableFamilyNetdev},
	} {
		objects, err := batch.connection.GetNamedObjects(table)
		if err != nil {
			return nil, fmt.Errorf("read instance counters of %s: %w", table.Name, err)
		}
		for _, object := range objects {
			named, ok := object.(*nftables.NamedObj)
			if !ok {
				continue
			}
			if counter, ok := named.Obj.(*expr.Counter); ok {
				totals[named.Name] = CounterReading{Bytes: counter.Bytes, Packets: counter.Packets}
			}
		}
	}
	return totals, nil
}

func addressElements(addresses []netip.Addr) []nftables.SetElement {
	elements := make([]nftables.SetElement, 0, len(addresses))
	for _, address := range addresses {
		if address.Is4() {
			encoded := address.As4()
			elements = append(elements, nftables.SetElement{Key: encoded[:]})
		}
	}
	return elements
}

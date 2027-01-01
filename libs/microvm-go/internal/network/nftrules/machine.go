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
	"net/netip"
	"slices"

	"github.com/google/nftables"
	"github.com/google/nftables/expr"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"golang.org/x/sys/unix"
)

const ipv6TableSuffix = "6"

var ErrInvalidMachine = errors.New("invalid machine network rules")

type Machine struct {
	Table        string
	VethPrefix   string
	Transit      netip.Prefix
	Environments [][]netip.Addr
	ServicePorts []uint16
	ResolverPort uint16
	Uplinks      []string
	Denied       []netip.Prefix
	WebOnly      []netip.Addr
}

type machineChains struct {
	table       *nftables.Table
	input       *nftables.Chain
	forward     *nftables.Chain
	postrouting *nftables.Chain
}

func ApplyMachine(machine Machine) error {
	if machine.Table == "" || machine.VethPrefix == "" || !machine.Transit.Addr().Is4() {
		return fmt.Errorf("%w: a table, a veth prefix and an IPv4 transit range are required", ErrInvalidMachine)
	}
	batch, err := newRulesetBatch(machineNamespace)
	if err != nil {
		return err
	}
	chains := addMachineChains(batch, machine.Table)
	addMachineInputRules(batch, chains, machine)
	addMachineForwardRules(batch, chains, machine)
	batch.addRule(rule(chains.table, chains.postrouting,
		addressMatch(ipv4SourceOffset, machine.Transit, expr.CmpOpEq),
		interfacePrefixCompare(expr.MetaKeyOIFNAME, machine.VethPrefix, expr.CmpOpNeq),
		[]expr.Any{&expr.Masq{}}))
	addMachineIPv6Rules(batch, machine)
	if err := batch.flush(); err != nil {
		return fmt.Errorf("commit machine network rules: %w", err)
	}
	return nil
}

func addMachineChains(batch *rulesetBatch, tableName string) machineChains {
	table := batch.addTable(&nftables.Table{Name: tableName, Family: nftables.TableFamilyIPv4})
	acceptPolicy := nftables.ChainPolicyAccept
	chain := func(name string, chainType nftables.ChainType, hook *nftables.ChainHook, priority *nftables.ChainPriority) *nftables.Chain {
		created := batch.addChain(&nftables.Chain{
			Name: name, Table: table, Type: chainType, Hooknum: hook, Priority: priority, Policy: &acceptPolicy,
		})
		batch.flushChain(created)
		return created
	}
	return machineChains{
		table:       table,
		input:       chain(inputChainName, nftables.ChainTypeFilter, nftables.ChainHookInput, nftables.ChainPriorityFilter),
		forward:     chain(forwardChainName, nftables.ChainTypeFilter, nftables.ChainHookForward, nftables.ChainPriorityFilter),
		postrouting: chain(postroutingChain, nftables.ChainTypeNAT, nftables.ChainHookPostrouting, nftables.ChainPriorityNATSource),
	}
}

func addMachineInputRules(batch *rulesetBatch, chains machineChains, machine Machine) {
	fromInstance := interfacePrefixMatch(expr.MetaKeyIIFNAME, machine.VethPrefix)
	for _, port := range machine.ServicePorts {
		batch.addRule(rule(chains.table, chains.input, fromInstance, portMatch(unix.IPPROTO_TCP, netpolicy.SinglePort(port)), verdict(accept())))
	}
	if machine.ResolverPort != 0 {
		notFromInstance := interfacePrefixCompare(expr.MetaKeyIIFNAME, machine.VethPrefix, expr.CmpOpNeq)
		for _, protocol := range []byte{unix.IPPROTO_TCP, unix.IPPROTO_UDP} {
			resolver := portMatch(protocol, netpolicy.SinglePort(machine.ResolverPort))
			batch.addRule(rule(chains.table, chains.input, fromInstance, resolver, verdict(accept())))
			batch.addRule(rule(chains.table, chains.input, notFromInstance, resolver, verdict(drop())))
		}
	}
	batch.addRule(rule(chains.table, chains.input, fromInstance, verdict(drop())))
}

func addMachineForwardRules(batch *rulesetBatch, chains machineChains, machine Machine) {
	table, forward := chains.table, chains.forward
	fromInstance := interfacePrefixMatch(expr.MetaKeyIIFNAME, machine.VethPrefix)
	toInstance := interfacePrefixMatch(expr.MetaKeyOIFNAME, machine.VethPrefix)
	for _, uplink := range machine.Uplinks {
		batch.addRule(rule(table, forward,
			interfaceMatch(expr.MetaKeyIIFNAME, uplink, expr.CmpOpEq),
			interfaceMatch(expr.MetaKeyOIFNAME, uplink, expr.CmpOpEq), verdict(drop())))
	}
	addEnvironmentSets(batch, table, machine.Environments)
	batch.addRule(rule(table, forward, fromInstance, toInstance, sameEnvironmentMatch(), verdict(accept())))
	batch.addRule(rule(table, forward, fromInstance, toInstance, verdict(drop())))
	batch.addRule(rule(table, forward, toInstance, establishedMatch(), verdict(accept())))
	batch.addRule(rule(table, forward, toInstance, verdict(drop())))
	for _, prefix := range machine.Denied {
		if prefix.Addr().Is4() {
			batch.addRule(rule(table, forward, fromInstance,
				addressMatch(ipv4DestinationOffset, prefix, expr.CmpOpEq), verdict(drop())))
		}
	}
	for _, address := range machine.WebOnly {
		for _, blocked := range nonWebMatches() {
			batch.addRule(rule(table, forward, fromInstance,
				addressMatch(ipv4DestinationOffset, hostPrefix(address), expr.CmpOpEq), blocked, verdict(drop())))
		}
	}
	batch.addRule(rule(table, forward, fromInstance, addressMatch(ipv4SourceOffset, machine.Transit, expr.CmpOpEq), verdict(accept())))
	batch.addRule(rule(table, forward, fromInstance, verdict(drop())))
}

func addMachineIPv6Rules(batch *rulesetBatch, machine Machine) {
	table := batch.addTable(&nftables.Table{Name: machine.Table + ipv6TableSuffix, Family: nftables.TableFamilyIPv6})
	acceptPolicy := nftables.ChainPolicyAccept
	for _, hook := range []struct {
		name string
		hook *nftables.ChainHook
	}{
		{name: inputChainName, hook: nftables.ChainHookInput},
		{name: forwardChainName, hook: nftables.ChainHookForward},
	} {
		chain := batch.addChain(&nftables.Chain{
			Name: hook.name, Table: table, Type: nftables.ChainTypeFilter,
			Hooknum: hook.hook, Priority: nftables.ChainPriorityFilter, Policy: &acceptPolicy,
		})
		batch.flushChain(chain)
		batch.addRule(rule(table, chain, interfacePrefixMatch(expr.MetaKeyIIFNAME, machine.VethPrefix), verdict(drop())))
		batch.addRule(rule(table, chain, interfacePrefixMatch(expr.MetaKeyOIFNAME, machine.VethPrefix), verdict(drop())))
	}
}

func RemoveMachine(tableName string) error {
	batch, err := newRulesetBatch(machineNamespace)
	if err != nil {
		return err
	}
	removed := false
	for _, family := range []struct {
		family nftables.TableFamily
		name   string
	}{
		{family: nftables.TableFamilyIPv4, name: tableName},
		{family: nftables.TableFamilyIPv6, name: tableName + ipv6TableSuffix},
	} {
		tables, err := batch.connection.ListTablesOfFamily(family.family)
		if err != nil {
			return fmt.Errorf("list machine network tables: %w", err)
		}
		index := slices.IndexFunc(tables, func(table *nftables.Table) bool { return table.Name == family.name })
		if index >= 0 {
			batch.delTable(tables[index])
			removed = true
		}
	}
	if !removed {
		return nil
	}
	if err := batch.flush(); err != nil {
		return fmt.Errorf("remove machine network rules: %w", err)
	}
	return nil
}

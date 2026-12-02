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

package netrules

import (
	"errors"
	"fmt"
	"net/netip"
	"slices"

	"github.com/google/nftables"
	"github.com/google/nftables/expr"
	"golang.org/x/sys/unix"
)

const (
	hostTableName     = "snapflow_host"
	hostIPv6TableName = "snapflow_host6"
)

var ErrInvalidHost = errors.New("invalid host network rules")

type PeerLink struct {
	Left  netip.Addr
	Right netip.Addr
}

type Host struct {
	VethPrefix   string
	Transit      netip.Prefix
	Peers        []PeerLink
	HostServices []uint16
	ResolverPort uint16
	Uplinks      []string
	Denied       []netip.Prefix
}

type hostChains struct {
	table       *nftables.Table
	input       *nftables.Chain
	forward     *nftables.Chain
	postrouting *nftables.Chain
}

func ApplyHost(host Host) error {
	if host.VethPrefix == "" || !host.Transit.Addr().Is4() {
		return fmt.Errorf("%w: a veth prefix and an IPv4 transit range are required", ErrInvalidHost)
	}
	batch, err := newRulesetBatch(hostNamespace)
	if err != nil {
		return err
	}
	chains := addHostChains(batch)
	addHostInputRules(batch, chains, host)
	addHostForwardRules(batch, chains, host)
	batch.addRule(rule(chains.table, chains.postrouting,
		addressMatch(ipv4SourceOffset, host.Transit, expr.CmpOpEq),
		interfacePrefixCompare(expr.MetaKeyOIFNAME, host.VethPrefix, expr.CmpOpNeq),
		[]expr.Any{&expr.Masq{}}))
	addHostIPv6Rules(batch, host.VethPrefix)
	if err := batch.flush(); err != nil {
		return fmt.Errorf("commit host network rules: %w", err)
	}
	return nil
}

func addHostChains(batch *rulesetBatch) hostChains {
	table := batch.addTable(&nftables.Table{Name: hostTableName, Family: nftables.TableFamilyIPv4})
	acceptPolicy := nftables.ChainPolicyAccept
	chain := func(name string, chainType nftables.ChainType, hook *nftables.ChainHook, priority *nftables.ChainPriority) *nftables.Chain {
		created := batch.addChain(&nftables.Chain{
			Name: name, Table: table, Type: chainType, Hooknum: hook, Priority: priority, Policy: &acceptPolicy,
		})
		batch.flushChain(created)
		return created
	}
	return hostChains{
		table:       table,
		input:       chain(inputChainName, nftables.ChainTypeFilter, nftables.ChainHookInput, nftables.ChainPriorityFilter),
		forward:     chain(forwardChainName, nftables.ChainTypeFilter, nftables.ChainHookForward, nftables.ChainPriorityFilter),
		postrouting: chain(postroutingChain, nftables.ChainTypeNAT, nftables.ChainHookPostrouting, nftables.ChainPriorityNATSource),
	}
}

func addHostInputRules(batch *rulesetBatch, chains hostChains, host Host) {
	fromSandbox := interfacePrefixMatch(expr.MetaKeyIIFNAME, host.VethPrefix)
	for _, port := range host.HostServices {
		batch.addRule(rule(chains.table, chains.input, fromSandbox, portMatch(unix.IPPROTO_TCP, singlePort(port)), verdict(accept())))
	}
	if host.ResolverPort != 0 {
		notFromSandbox := interfacePrefixCompare(expr.MetaKeyIIFNAME, host.VethPrefix, expr.CmpOpNeq)
		for _, protocol := range []byte{unix.IPPROTO_TCP, unix.IPPROTO_UDP} {
			resolver := portMatch(protocol, singlePort(host.ResolverPort))
			batch.addRule(rule(chains.table, chains.input, fromSandbox, resolver, verdict(accept())))
			batch.addRule(rule(chains.table, chains.input, notFromSandbox, resolver, verdict(drop())))
		}
	}
	batch.addRule(rule(chains.table, chains.input, fromSandbox, verdict(drop())))
}

func addHostForwardRules(batch *rulesetBatch, chains hostChains, host Host) {
	table, forward := chains.table, chains.forward
	fromSandbox := interfacePrefixMatch(expr.MetaKeyIIFNAME, host.VethPrefix)
	toSandbox := interfacePrefixMatch(expr.MetaKeyOIFNAME, host.VethPrefix)
	for _, uplink := range host.Uplinks {
		batch.addRule(rule(table, forward,
			interfaceMatch(expr.MetaKeyIIFNAME, uplink, expr.CmpOpEq),
			interfaceMatch(expr.MetaKeyOIFNAME, uplink, expr.CmpOpEq), verdict(drop())))
	}
	for _, link := range host.Peers {
		for _, pair := range [][2]netip.Addr{{link.Left, link.Right}, {link.Right, link.Left}} {
			batch.addRule(rule(table, forward, fromSandbox, toSandbox,
				addressMatch(ipv4SourceOffset, hostPrefix(pair[0]), expr.CmpOpEq),
				addressMatch(ipv4DestinationOffset, hostPrefix(pair[1]), expr.CmpOpEq), verdict(accept())))
		}
	}
	batch.addRule(rule(table, forward, fromSandbox, toSandbox, establishedMatch(), verdict(accept())))
	batch.addRule(rule(table, forward, fromSandbox, toSandbox, verdict(drop())))
	batch.addRule(rule(table, forward, toSandbox, establishedMatch(), verdict(accept())))
	batch.addRule(rule(table, forward, toSandbox, verdict(drop())))
	for _, prefix := range host.Denied {
		if prefix.Addr().Is4() {
			batch.addRule(rule(table, forward, fromSandbox,
				addressMatch(ipv4DestinationOffset, prefix, expr.CmpOpEq), verdict(drop())))
		}
	}
	batch.addRule(rule(table, forward, fromSandbox, addressMatch(ipv4SourceOffset, host.Transit, expr.CmpOpEq), verdict(accept())))
	batch.addRule(rule(table, forward, fromSandbox, verdict(drop())))
}

func addHostIPv6Rules(batch *rulesetBatch, vethPrefix string) {
	table := batch.addTable(&nftables.Table{Name: hostIPv6TableName, Family: nftables.TableFamilyIPv6})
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
		batch.addRule(rule(table, chain, interfacePrefixMatch(expr.MetaKeyIIFNAME, vethPrefix), verdict(drop())))
		batch.addRule(rule(table, chain, interfacePrefixMatch(expr.MetaKeyOIFNAME, vethPrefix), verdict(drop())))
	}
}

func RemoveHost() error {
	batch, err := newRulesetBatch(hostNamespace)
	if err != nil {
		return err
	}
	removed := false
	for _, family := range []struct {
		family nftables.TableFamily
		name   string
	}{
		{family: nftables.TableFamilyIPv4, name: hostTableName},
		{family: nftables.TableFamilyIPv6, name: hostIPv6TableName},
	} {
		tables, err := batch.connection.ListTablesOfFamily(family.family)
		if err != nil {
			return fmt.Errorf("list host network tables: %w", err)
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
		return fmt.Errorf("remove host network rules: %w", err)
	}
	return nil
}

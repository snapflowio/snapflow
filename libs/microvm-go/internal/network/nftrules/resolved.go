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
	"fmt"
	"net/netip"
	"time"

	"github.com/google/nftables"
	"github.com/google/nftables/expr"
)

const (
	setResolvedAllowed      = "resolved_allowed"
	ResolvedAllowedCapacity = 16384
)

type ResolvedAddress struct {
	Address netip.Addr
	Timeout time.Duration
}

func resolvedAllowedSet(table *nftables.Table) *nftables.Set {
	return &nftables.Set{
		Table: table, Name: setResolvedAllowed, KeyType: nftables.TypeIPAddr,
		HasTimeout: true, Size: ResolvedAllowedCapacity,
	}
}

func addResolvedAllowedSet(batch *rulesetBatch, table *nftables.Table, policy Policy) {
	set := batch.addSet(resolvedAllowedSet(table), nil)
	if policy.ResetResolved {
		batch.replaceSetElements(set, nil)
		return
	}
	if withdrawn := addressElements(policy.WithdrawnResolved); len(withdrawn) > 0 {
		batch.addSetElements(set, withdrawn)
		batch.deleteSetElements(set, withdrawn)
	}
}

func resolvedAllowedMatch() []expr.Any {
	return []expr.Any{
		&expr.Payload{DestRegister: matchRegister, Base: expr.PayloadBaseNetworkHeader, Offset: ipv4DestinationOffset, Len: ipv4AddressBytes},
		setLookup(matchRegister, setResolvedAllowed),
	}
}

func AllowResolved(namespaceFd int, addresses []ResolvedAddress) error {
	elements := make([]nftables.SetElement, 0, len(addresses))
	for _, resolved := range addresses {
		if !resolved.Address.Is4() || resolved.Timeout <= 0 {
			return fmt.Errorf("%w: resolved address %s with timeout %s", ErrInvalidInstance, resolved.Address, resolved.Timeout)
		}
		encoded := resolved.Address.As4()
		elements = append(elements, nftables.SetElement{Key: encoded[:], Timeout: resolved.Timeout})
	}
	if len(elements) == 0 {
		return nil
	}
	batch, err := newRulesetBatch(namespaceFd)
	if err != nil {
		return err
	}
	set := resolvedAllowedSet(&nftables.Table{Name: instanceTableName, Family: nftables.TableFamilyIPv4})
	batch.addSetElements(set, elements)
	batch.deleteSetElements(set, elements)
	batch.addSetElements(set, elements)
	if err := batch.flush(); err != nil {
		return fmt.Errorf("allow resolved addresses: %w", err)
	}
	return nil
}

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
	"errors"
	"fmt"
	"net/netip"
	"slices"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/vishvananda/netlink"
	"github.com/vishvananda/netns"
	"golang.org/x/sys/unix"
)

const flowRevocationAttempts = 3

type flowAdmission struct {
	netpolicy.Revocation
}

func RevokeFlows(namespaceFd int, instance netpolicy.Sandbox, revokeResolved bool, withdrawn []netip.Prefix) error {
	handle, err := netlink.NewHandleAt(netns.NsHandle(namespaceFd), unix.NETLINK_NETFILTER)
	if err != nil {
		return fmt.Errorf("open instance namespace conntrack handle: %w", err)
	}
	defer handle.Close()
	admission := flowAdmission{netpolicy.Revocation{Sandbox: instance, Resolved: revokeResolved, Withdrawn: withdrawn}}
	for range flowRevocationAttempts {
		_, err = handle.ConntrackDeleteFilters(netlink.ConntrackTable, netlink.InetFamily(unix.AF_INET), admission)
		if !errors.Is(err, netlink.ErrDumpInterrupted) {
			break
		}
	}
	if err != nil {
		return fmt.Errorf("revoke instance flows the egress policy no longer admits: %w", err)
	}
	return nil
}

func (admission flowAdmission) MatchConntrackFlow(flow *netlink.ConntrackFlow) bool {
	source, sourceParsed := netip.AddrFromSlice(flow.Forward.SrcIP)
	destination, destinationParsed := netip.AddrFromSlice(flow.Forward.DstIP)
	replySource, replyParsed := netip.AddrFromSlice(flow.Reverse.SrcIP)
	if !sourceParsed || !destinationParsed || !replyParsed {
		return false
	}
	source, destination, replySource = source.Unmap(), destination.Unmap(), replySource.Unmap()
	switch {
	case source == admission.Sandbox.GuestIP:
		return !admission.Admits(replySource, flow.Forward.Protocol, flow.Reverse.SrcPort)
	case replySource == admission.Sandbox.GuestIP && destination == admission.Sandbox.TransitIP:
		return !slices.Contains(admission.Sandbox.Peers, source)
	}
	return false
}

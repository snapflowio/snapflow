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

const (
	globalUnicastIPv6Prefix = "2000::/3"
	nat64Prefix             = "64:ff9b::/96"
	nat64EmbeddedOffset     = 12
	sixToFourPrefix         = "2002::/16"
	sixToFourEmbeddedOffset = 2
	ipv4Bytes               = 4
)

func nonPublicIPv6Ranges() []netip.Prefix {
	return []netip.Prefix{
		netip.MustParsePrefix("2001::/32"),
		netip.MustParsePrefix("2001:2::/48"),
		netip.MustParsePrefix("2001:db8::/32"),
		netip.MustParsePrefix("3fff::/20"),
	}
}

func PublicAddress(address netip.Addr) bool {
	address = address.Unmap()
	if embedded, found := EmbeddedIPv4(address); found {
		return PublicAddress(embedded)
	}
	if !address.IsValid() || !address.IsGlobalUnicast() || address.IsPrivate() {
		return false
	}
	if address.Is4() {
		return !containedIn(ProtectedDestinations(), address)
	}
	return netip.MustParsePrefix(globalUnicastIPv6Prefix).Contains(address) && !containedIn(nonPublicIPv6Ranges(), address)
}

func EmbeddedIPv4(address netip.Addr) (netip.Addr, bool) {
	switch {
	case netip.MustParsePrefix(nat64Prefix).Contains(address):
		return embeddedIPv4(address, nat64EmbeddedOffset), true
	case netip.MustParsePrefix(sixToFourPrefix).Contains(address):
		return embeddedIPv4(address, sixToFourEmbeddedOffset), true
	}
	return netip.Addr{}, false
}

func containedIn(prefixes []netip.Prefix, address netip.Addr) bool {
	return slices.ContainsFunc(prefixes, func(prefix netip.Prefix) bool {
		return prefix.Contains(address)
	})
}

func embeddedIPv4(address netip.Addr, offset int) netip.Addr {
	bytes := address.As16()
	return netip.AddrFrom4([ipv4Bytes]byte(bytes[offset : offset+ipv4Bytes]))
}

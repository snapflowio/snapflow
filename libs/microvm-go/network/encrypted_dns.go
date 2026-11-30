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
	"net/netip"
	"slices"
	"strings"
)

const applicationDNSCanary = "use-application-dns.net"

func publicResolverAddresses() []netip.Addr {
	values := []string{
		"1.0.0.1", "1.0.0.2", "1.0.0.3", "1.1.1.1", "1.1.1.2", "1.1.1.3",
		"104.16.248.249", "104.16.249.249", "162.159.36.1", "162.159.46.1",
		"8.8.4.4", "8.8.8.8",
		"9.9.9.9", "9.9.9.10", "9.9.9.11", "149.112.112.10", "149.112.112.11", "149.112.112.112",
		"208.67.220.123", "208.67.220.220", "208.67.222.123", "208.67.222.222", "146.112.41.2",
		"94.140.14.14", "94.140.14.15", "94.140.14.140", "94.140.14.141", "94.140.15.15", "94.140.15.16",
		"185.228.168.9", "185.228.168.10", "185.228.168.168", "185.228.169.9", "185.228.169.11", "185.228.169.168",
		"45.90.28.0", "45.90.30.0",
		"76.76.2.0", "76.76.2.1", "76.76.10.0", "76.76.10.1",
		"194.242.2.2", "194.242.2.3", "194.242.2.4", "194.242.2.5", "194.242.2.6", "194.242.2.9",
		"185.222.222.222", "45.11.45.11",
		"193.110.81.0", "193.110.81.9", "185.253.5.0", "185.253.5.9",
		"8.20.247.20", "8.26.56.26",
		"74.82.42.42", "223.5.5.5", "223.6.6.6", "119.29.29.29", "1.12.12.12", "120.53.53.53",
	}
	addresses := make([]netip.Addr, len(values))
	for index, value := range values {
		addresses[index] = netip.MustParseAddr(value)
	}
	slices.SortFunc(addresses, netip.Addr.Compare)
	return addresses
}

func encryptedDNSDomains() []string {
	return []string{
		applicationDNSCanary,
		"cloudflare-dns.com", "one.one.one.one", "1dot1dot1dot1.cloudflare-dns.com",
		"dns.google", "dns.google.com", "dns64.dns.google",
		"dns.quad9.net", "dns9.quad9.net", "dns10.quad9.net", "dns11.quad9.net",
		"doh.opendns.com", "doh.familyshield.opendns.com", "dns.umbrella.com",
		"dns.nextdns.io", "dns.adguard-dns.com", "dns.adguard.com", "unfiltered.adguard-dns.com",
		"family.adguard-dns.com", "doh.cleanbrowsing.org", "dns.mullvad.net", "doh.mullvad.net",
		"dns.controld.com", "freedns.controld.com", "doh.dns.sb", "dns.sb", "dns0.eu",
		"doh.libredns.gr", "dns.alidns.com", "doh.pub", "dns.pub", "dns.twnic.tw",
		"ordns.he.net", "doh.xfinity.com", "dns.digitale-gesellschaft.ch", "doh.applied-privacy.net",
		"dns.switch.ch", "odvr.nic.cz", "doh.ffmuc.net", "dns.njal.la",
	}
}

func encryptedDNSHosts() []string {
	return []string{
		"cloudflare-dns.com", "mozilla.cloudflare-dns.com", "chrome.cloudflare-dns.com", "dns.google",
		"dns.quad9.net", "doh.opendns.com", "dns.nextdns.io", "dns.adguard-dns.com", "doh.cleanbrowsing.org",
		"dns.mullvad.net", "dns.controld.com", "doh.dns.sb", "dns0.eu", "dns.alidns.com", "doh.pub",
	}
}

func isEncryptedDNSDomain(name string) bool {
	name = strings.ToLower(strings.TrimSuffix(name, "."))
	for _, domain := range encryptedDNSDomains() {
		if name == domain || strings.HasSuffix(name, "."+domain) {
			return true
		}
	}
	return false
}

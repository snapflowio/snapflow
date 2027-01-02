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

package dnsguard

import (
	"fmt"
	"net"
	"net/netip"
	"slices"
	"strings"
	"time"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

const (
	maxAllowedDomains = 64
	minimumDNSTTL     = 5 * time.Second
	maximumDNSTTL     = 5 * time.Minute
	maxDomainLength   = 253
	maxDomainLabel    = 63
	dnsPort           = "53"
)

func ParseDomainAllowList(value *string) ([]string, error) {
	if value == nil {
		return nil, nil
	}
	seen := make(map[string]struct{})
	domains := make([]string, 0)
	for _, candidate := range strings.Split(*value, ",") {
		domain := CanonicalDomain(strings.TrimSpace(candidate))
		if domain == "" {
			continue
		}
		if strings.Contains(domain, "*") {
			return nil, fmt.Errorf("domain allow-list entry %q uses an unsupported wildcard", candidate)
		}
		if !validDomain(domain) {
			return nil, fmt.Errorf("domain allow-list entry %q is invalid", candidate)
		}
		if _, exists := seen[domain]; exists {
			continue
		}
		seen[domain] = struct{}{}
		domains = append(domains, domain)
		if len(domains) > maxAllowedDomains {
			return nil, fmt.Errorf("domain allow list cannot contain more than %d entries", maxAllowedDomains)
		}
	}
	slices.Sort(domains)
	return domains, nil
}

func validDomain(value string) bool {
	if len(value) == 0 || len(value) > maxDomainLength {
		return false
	}
	for _, label := range strings.Split(value, ".") {
		if len(label) == 0 || len(label) > maxDomainLabel || label[0] == '-' || label[len(label)-1] == '-' {
			return false
		}
		for _, character := range label {
			if (character < 'a' || character > 'z') && (character < '0' || character > '9') && character != '-' {
				return false
			}
		}
	}
	return true
}

func CanonicalDomain(name string) string {
	return strings.ToLower(strings.TrimSuffix(name, "."))
}

func matchesDomain(name string, domains []string) bool {
	name = CanonicalDomain(name)
	return slices.ContainsFunc(domains, func(domain string) bool { return dns.IsSubDomain(domain, name) })
}

func AllowedQuestion(domains []string, request *dns.Msg) bool {
	return len(request.Question) == 1 && slices.Contains(domains, CanonicalDomain(request.Question[0].Name))
}

func ResolvedAddresses(question string, response *dns.Msg, denied []netip.Prefix) ([]netip.Addr, time.Duration) {
	ttl := maximumDNSTTL
	for _, answer := range response.Answer {
		ttl = min(ttl, time.Duration(answer.Header().Ttl)*time.Second)
	}
	ttl = max(ttl, minimumDNSTTL)
	names := aliasChain(question, response.Answer)
	addresses := make([]netip.Addr, 0, len(response.Answer))
	for _, answer := range response.Answer {
		answer.Header().Ttl = uint32(ttl.Seconds())
		record, ok := answer.(*dns.A)
		if !ok {
			continue
		}
		if _, asked := names[CanonicalDomain(record.Hdr.Name)]; !asked {
			continue
		}
		address, ok := netip.AddrFromSlice(record.A)
		if !ok {
			continue
		}
		address = address.Unmap()
		if !address.Is4() || slices.ContainsFunc(denied, func(prefix netip.Prefix) bool { return prefix.Contains(address) }) {
			continue
		}
		addresses = append(addresses, address)
	}
	slices.SortFunc(addresses, netip.Addr.Compare)
	return slices.Compact(addresses), ttl
}

func aliasChain(question string, answers []dns.RR) map[string]struct{} {
	targets := make(map[string]string)
	for _, answer := range answers {
		if alias, ok := answer.(*dns.CNAME); ok {
			targets[CanonicalDomain(alias.Hdr.Name)] = CanonicalDomain(alias.Target)
		}
	}
	names := make(map[string]struct{}, len(targets)+1)
	for name, linked := CanonicalDomain(question), true; linked; name, linked = targets[name] {
		if _, seen := names[name]; seen {
			break
		}
		names[name] = struct{}{}
	}
	return names
}

func trustedDNSEndpoint(value string) (string, error) {
	value = strings.TrimSpace(value)
	if addressPort, err := netip.ParseAddrPort(value); err == nil {
		return addressPort.String(), nil
	}
	address, err := netip.ParseAddr(value)
	if err != nil {
		return "", err
	}
	return net.JoinHostPort(address.String(), dnsPort), nil
}

func addressIsProtected(address netip.Addr) bool {
	for _, prefix := range netpolicy.ProtectedDestinations() {
		if prefix.Contains(address) {
			return true
		}
	}
	return false
}

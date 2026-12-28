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

package guestinit

import (
	"net/netip"
	"slices"
	"strings"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const domainSeparator = "."

type podNames struct {
	addresses     map[string][]netip.Addr
	searchDomains []string
}

func newPodNames(pod guestconfig.PodConfig, networks map[string]*containerNetwork) podNames {
	names := podNames{addresses: make(map[string][]netip.Addr), searchDomains: pod.SearchDomains}
	for _, container := range pod.Containers {
		names.add(networks[container.Name], append([]string{container.Name}, container.NetworkAliases...)...)
	}
	for _, container := range pod.Containers {
		if hostname := container.Hostname; hostname != "" && len(names.addresses[canonicalName(hostname)]) == 0 {
			names.add(networks[container.Name], hostname)
		}
	}
	return names
}

func (names podNames) add(network *containerNetwork, aliases ...string) {
	if !network.address.IsValid() {
		return
	}
	for _, alias := range aliases {
		name := canonicalName(alias)
		if !slices.Contains(names.addresses[name], network.address) {
			names.addresses[name] = append(names.addresses[name], network.address)
		}
	}
}

func (names podNames) lookup(question string) []netip.Addr {
	name := canonicalName(question)
	if addresses := names.addresses[name]; len(addresses) > 0 {
		return addresses
	}
	for _, domain := range names.searchDomains {
		if relative, found := strings.CutSuffix(name, domainSeparator+domain); found {
			return names.addresses[relative]
		}
	}
	return nil
}

func (names podNames) answer(request *dns.Msg) (*dns.Msg, bool) {
	if len(request.Question) != 1 || request.Question[0].Qclass != dns.ClassINET {
		return nil, false
	}
	question := request.Question[0]
	addresses := names.lookup(question.Name)
	if len(addresses) == 0 {
		return nil, false
	}
	response := new(dns.Msg)
	response.SetReply(request)
	response.RecursionAvailable = true
	if question.Qtype != dns.TypeA && question.Qtype != dns.TypeANY {
		return response, true
	}
	for _, address := range addresses {
		response.Answer = append(response.Answer, &dns.A{
			Hdr: dns.RR_Header{Name: question.Name, Rrtype: dns.TypeA, Class: dns.ClassINET, Ttl: uint32(resolverRecordTTL.Seconds())},
			A:   address.AsSlice(),
		})
	}
	return response, true
}

func canonicalName(name string) string {
	return strings.ToLower(strings.TrimSuffix(name, domainSeparator))
}

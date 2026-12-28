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
	mathrand "math/rand/v2"
	"net"
	"net/netip"
	"strings"
	"time"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go"
)

const environmentRecordTTL = 5 * time.Second

type environmentLookup func(instanceID, name string) ([]netip.Addr, bool)

func environmentName(question string) (name string, qualified bool) {
	name = canonicalDomain(question)
	if name == microvm.EnvironmentDomain {
		return "", true
	}
	return strings.CutSuffix(name, "."+microvm.EnvironmentDomain)
}

func (guard *resolverGuard) environmentAnswer(instanceID string, request *dns.Msg) (*dns.Msg, bool) {
	if len(request.Question) != 1 {
		return nil, false
	}
	question := request.Question[0]
	name, qualified := environmentName(question.Name)
	addresses, known := guard.environment(instanceID, name)
	if !known {
		if qualified {
			return failure(request, dns.RcodeNameError), true
		}
		return nil, false
	}
	response := new(dns.Msg)
	response.SetReply(request)
	response.RecursionAvailable = true
	if question.Qtype != dns.TypeA || question.Qclass != dns.ClassINET {
		return response, true
	}
	mathrand.Shuffle(len(addresses), func(left, right int) {
		addresses[left], addresses[right] = addresses[right], addresses[left]
	})
	for _, address := range addresses {
		response.Answer = append(response.Answer, &dns.A{
			Hdr: dns.RR_Header{Name: question.Name, Rrtype: dns.TypeA, Class: dns.ClassINET, Ttl: uint32(environmentRecordTTL.Seconds())},
			A:   net.IP(address.AsSlice()),
		})
	}
	return response, true
}

func datagramSize(request *dns.Msg) int {
	if options := request.IsEdns0(); options != nil {
		return max(int(options.UDPSize()), dns.MinMsgSize)
	}
	return dns.MinMsgSize
}

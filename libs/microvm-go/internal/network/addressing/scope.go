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

package addressing

import (
	"net/netip"

	"github.com/snapflowio/microvm-go/internal/network/dnsguard"
)

const (
	liveNamespacePrefix  = "sf-"
	liveVethPrefix       = "sfh"
	liveMachineTable     = "snapflow_machine"
	liveTransit          = "100.79.0.0/16"
	ProbeNamespacePrefix = "sfprobe-"
	probeSandboxPrefix   = ProbeNamespacePrefix + "sandbox-"
	probeVethPrefix      = "sfprb"
	probeMachineTable    = "snapflow_probe"
	probeTransit         = "100.78.0.0/28"
)

type Scope struct {
	NamespacePrefix string
	VethPrefix      string
	MachineTable    string
	Transit         netip.Prefix
	ResolverPort    uint16
	SharesUpload    bool
}

func LiveScope() Scope {
	return Scope{
		NamespacePrefix: liveNamespacePrefix,
		VethPrefix:      liveVethPrefix,
		MachineTable:    liveMachineTable,
		Transit:         netip.MustParsePrefix(liveTransit),
		ResolverPort:    dnsguard.ResolverGuardPort,
		SharesUpload:    true,
	}
}

func ProbeScope() Scope {
	return Scope{
		NamespacePrefix: probeSandboxPrefix,
		VethPrefix:      probeVethPrefix,
		MachineTable:    probeMachineTable,
		Transit:         netip.MustParsePrefix(probeTransit),
	}
}

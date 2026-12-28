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

package usernet

import (
	"net/netip"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

type Shape struct {
	BitsPerSecond uint64
	BurstBytes    uint64
}

type SandboxRequest struct {
	Name            string
	Sandbox         netpolicy.Sandbox
	Upload          Shape
	Download        Shape
	RevokeResolved  bool
	WithdrawnRanges []netip.Prefix
}

type Meter struct {
	InternetEgressBytes  uint64
	InternetIngressBytes uint64
	MachineEgressBytes   uint64
	MachineIngressBytes  uint64
	PeerBytes            uint64
	LinkEgressBytes      uint64
	LinkIngressBytes     uint64
}

type Reading struct {
	Meter Meter
	Guard microvm.GuardReading
}

type Sockets struct {
	Control  string
	Streams  string
	Resolver string
}

type streamRequest struct {
	Sandbox string
	Dial    *dialRequest `json:",omitempty"`
}

type dialRequest struct {
	Network string
	Port    uint16
}

type streamResponse struct {
	Error string
}

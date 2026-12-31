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

package preflight

import (
	"log/slog"
	"net/netip"
)

const (
	BoundaryInternet         = "internet"
	BoundaryMachineLAN       = "machine-lan"
	BoundaryMachineTransit   = "machine-transit"
	BoundaryMachinePublic    = "machine-public"
	BoundaryGateway          = "gateway"
	BoundaryOtherSandbox     = "other-sandbox"
	BoundaryOtherEnvironment = "other-environment"
	BoundaryEnvironment      = "environment"
	BoundaryDetached         = "detached-from-environment"
	BoundarySpoofedIP        = "spoofed-ip"
	BoundarySpoofedMAC       = "spoofed-mac"
)

type IsolationConfig struct {
	DataDir             string
	MachineServicePorts []uint16
	PublicAddresses     []netip.Addr
	EdgeAddresses       []netip.Addr
	Logger              *slog.Logger
}

type IsolationOutcome struct {
	Boundary  string
	Target    string
	Reachable bool
	Err       error
}

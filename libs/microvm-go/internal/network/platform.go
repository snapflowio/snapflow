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
	"context"
	"net"
	"net/netip"

	"github.com/miekg/dns"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
)

type platformManager interface {
	Run(ctx context.Context)
	WaitReleased()
	Maintain(ctx context.Context) error
	Allocate(ctx context.Context, id string) (*addressing.Allocation, error)
	Release(ctx context.Context, id string, allocation *addressing.Allocation) error
	Reconcile(ctx context.Context, allocations map[string]addressing.Allocation, owners map[string]int) error
	DialGuest(ctx context.Context, allocation addressing.Allocation, networkName string, port int) (net.Conn, error)
	ReadMeter(ctx context.Context, allocation *addressing.Allocation) (addressing.MeterReading, error)
	ReadConnections(ctx context.Context, allocation *addressing.Allocation) ([]microvm.ConnectionRecord, error)
	ReadGuard(ctx context.Context, allocation *addressing.Allocation) (microvm.GuardReading, error)
	enforceBinding(ctx context.Context, binding PolicyBinding, peers []netip.Addr) error
	admitResolved(binding PolicyBinding, entries []netpolicy.ResolvedAddress) error
	applyMachine(ctx context.Context, force bool) error
	resolverServers(ctx context.Context) ([]*dns.Server, error)
}

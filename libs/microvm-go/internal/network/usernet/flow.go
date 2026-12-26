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
	"context"
	"net"
	"net/netip"
	"time"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"gvisor.dev/gvisor/pkg/tcpip/header"
)

type flowKind int

const (
	flowInternet flowKind = iota
	flowResolver
	flowService
	flowPeer
	flowFromPeer
	flowFromMachine
)

const (
	maximumFlows        = 8192
	resolverUDPSessions = 1024
	closedFlowLifetime  = 30 * time.Second
	idleTCPLifetime     = 2 * time.Hour
	pendingLifetime     = time.Minute
	idleUDPLifetime     = 30 * time.Second
	activeUDPLifetime   = 2 * time.Minute
)

type flowKey struct {
	protocol  uint8
	guestPort uint16
	remote    netip.AddrPort
}

type flow struct {
	key        flowKey
	kind       flowKind
	seenAt     time.Time
	inspected  bool
	answered   bool
	served     bool
	guestDone  bool
	remoteDone bool
	closed     bool
	context    context.Context
	release    context.CancelFunc
	datagrams  net.Conn
}

func newFlow(key flowKey, kind flowKind) *flow {
	ctx, release := context.WithCancel(context.Background())
	return &flow{key: key, kind: kind, context: ctx, release: release}
}

func (f *flow) observe(flags header.TCPFlags, fromGuest bool) {
	if flags.Contains(header.TCPFlagRst) {
		f.closed = true
		return
	}
	if flags.Contains(header.TCPFlagFin) {
		f.guestDone = f.guestDone || fromGuest
		f.remoteDone = f.remoteDone || !fromGuest
		f.closed = f.closed || (f.guestDone && f.remoteDone)
	}
}

func (f *flow) expired(now time.Time) bool {
	idle := now.Sub(f.seenAt)
	switch {
	case f.closed:
		return idle > closedFlowLifetime
	case f.served:
		return false
	case f.key.protocol != netpolicy.ProtocolTCP && f.answered:
		return idle > activeUDPLifetime
	case f.key.protocol != netpolicy.ProtocolTCP:
		return idle > idleUDPLifetime
	case f.kind == flowPeer || f.kind == flowFromPeer || f.kind == flowFromMachine:
		return idle > idleTCPLifetime
	}
	return idle > pendingLifetime
}

func (f *flow) countsAgainstLimit() bool {
	return !f.closed && f.kind != flowFromPeer && f.kind != flowFromMachine
}

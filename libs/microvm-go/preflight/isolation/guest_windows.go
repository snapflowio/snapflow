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

//go:build windows

package isolation

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/netip"
	"sync"

	"github.com/snapflowio/microvm-go/internal/guest/net"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/internal/network/nethost"
	"github.com/snapflowio/microvm-go/internal/network/usernet"
	"gvisor.dev/gvisor/pkg/buffer"
	"gvisor.dev/gvisor/pkg/tcpip"
	"gvisor.dev/gvisor/pkg/tcpip/adapters/gonet"
	"gvisor.dev/gvisor/pkg/tcpip/header"
	"gvisor.dev/gvisor/pkg/tcpip/link/channel"
	"gvisor.dev/gvisor/pkg/tcpip/network/ipv4"
	"gvisor.dev/gvisor/pkg/tcpip/stack"
	"gvisor.dev/gvisor/pkg/tcpip/transport/tcp"
)

const (
	probeGuestNIC   = tcpip.NICID(1)
	probeGuestQueue = 256
)

type probeGuest struct {
	instanceID string
	allocation addressing.Allocation
	stack      *stack.Stack
}

func (guest probeGuest) binding() network.PolicyBinding {
	return network.PolicyBinding{
		InstanceID: guest.instanceID, Namespace: guest.allocation.Namespace,
		TransitInstance: guest.allocation.TransitInstance, TransitMachine: guest.allocation.TransitMachine,
	}
}

func probeStreams(directory string) string {
	return nethost.Sockets(directory).Streams
}

func newProbeGuest(ctx context.Context, manager *network.Manager, cleanup *cleanupStack, instanceID, streams string) (probeGuest, error) {
	allocation, err := manager.Allocate(ctx, instanceID)
	if err != nil {
		return probeGuest{}, fmt.Errorf("allocate sandbox network: %w", err)
	}
	if allocation == nil {
		return probeGuest{}, errors.New("sandbox networking is disabled; check the transit range")
	}
	cleanup.push(func() error { return manager.Release(context.WithoutCancel(ctx), instanceID, allocation) })
	guest := probeGuest{instanceID: instanceID, allocation: *allocation}
	if err := manager.ApplyEgressPolicy(ctx, guest.binding()); err != nil {
		return probeGuest{}, fmt.Errorf("apply sandbox rules: %w", err)
	}
	link, err := usernet.AttachLink(ctx, streams, allocation.Namespace)
	if err != nil {
		return probeGuest{}, fmt.Errorf("attach the stand-in guest to its network: %w", err)
	}
	endpoint := channel.New(probeGuestQueue, guestnet.MTU, "")
	guest.stack = stack.New(stack.Options{
		NetworkProtocols:   []stack.NetworkProtocolFactory{ipv4.NewProtocol},
		TransportProtocols: []stack.TransportProtocolFactory{tcp.NewProtocol},
	})
	bridge := newProbeBridge(link, endpoint)
	cleanup.push(func() error {
		failure := bridge.close()
		guest.stack.Destroy()
		return failure
	})
	if err := guest.configure(endpoint, allocation); err != nil {
		return probeGuest{}, err
	}
	bridge.start()
	return guest, nil
}

func (guest probeGuest) configure(endpoint *channel.Endpoint, allocation *addressing.Allocation) error {
	address, err := netip.ParseAddr(allocation.IP)
	if err != nil {
		return fmt.Errorf("parse the stand-in guest address %q: %w", allocation.IP, err)
	}
	gateway, err := netip.ParseAddr(allocation.Gateway)
	if err != nil {
		return fmt.Errorf("parse the stand-in guest gateway %q: %w", allocation.Gateway, err)
	}
	if failure := guest.stack.CreateNIC(probeGuestNIC, endpoint); failure != nil {
		return fmt.Errorf("create the stand-in guest interface: %s", failure)
	}
	if err := guest.addAddress(address.String()); err != nil {
		return err
	}
	guest.stack.SetRouteTable([]tcpip.Route{{
		Destination: header.IPv4EmptySubnet, Gateway: tcpip.AddrFrom4(gateway.As4()), NIC: probeGuestNIC,
	}})
	return nil
}

func (guest probeGuest) addAddress(value string) error {
	address, err := netip.ParseAddr(value)
	if err != nil {
		return fmt.Errorf("parse stand-in guest address %q: %w", value, err)
	}
	assigned := tcpip.ProtocolAddress{Protocol: ipv4.ProtocolNumber, AddressWithPrefix: tcpip.AddressWithPrefix{
		Address: tcpip.AddrFrom4(address.As4()), PrefixLen: addressing.GuestPrefixBits,
	}}
	if failure := guest.stack.AddProtocolAddress(probeGuestNIC, assigned, stack.AddressProperties{}); failure != nil {
		return fmt.Errorf("add stand-in guest address %s: %s", value, failure)
	}
	return nil
}

func (guest probeGuest) listen(cleanup *cleanupStack) (int, error) {
	address, err := netip.ParseAddr(guest.allocation.IP)
	if err != nil {
		return 0, fmt.Errorf("parse the stand-in guest address %q: %w", guest.allocation.IP, err)
	}
	listener, err := gonet.ListenTCP(guest.stack, tcpip.FullAddress{NIC: probeGuestNIC, Addr: tcpip.AddrFrom4(address.As4())}, ipv4.ProtocolNumber)
	if err != nil {
		return 0, fmt.Errorf("start probe listener in the stand-in guest: %w", err)
	}
	return serveProbeListener(cleanup, listener)
}

func dialFrom(ctx context.Context, guest probeGuest, source, target string) error {
	dialCtx, cancel := context.WithTimeout(ctx, probeDialTimeout)
	defer cancel()
	destination, err := netip.ParseAddrPort(target)
	if err != nil {
		return fmt.Errorf("parse probe target %q: %w", target, err)
	}
	remote := tcpip.FullAddress{NIC: probeGuestNIC, Addr: tcpip.AddrFrom4(destination.Addr().As4()), Port: destination.Port()}
	var connection net.Conn
	if source == "" {
		connection, err = gonet.DialContextTCP(dialCtx, guest.stack, remote, ipv4.ProtocolNumber)
	} else {
		local, parseErr := netip.ParseAddr(source)
		if parseErr != nil {
			return fmt.Errorf("parse probe source %q: %w", source, parseErr)
		}
		bound := tcpip.FullAddress{NIC: probeGuestNIC, Addr: tcpip.AddrFrom4(local.As4())}
		connection, err = gonet.DialTCPWithBind(dialCtx, guest.stack, bound, remote, ipv4.ProtocolNumber)
	}
	if err != nil {
		return err
	}
	return connection.Close()
}

type probeBridge struct {
	link     net.Conn
	endpoint *channel.Endpoint
	context  context.Context
	cancel   context.CancelFunc
	running  sync.WaitGroup
	mu       sync.Mutex
	failures []error
}

func newProbeBridge(link net.Conn, endpoint *channel.Endpoint) *probeBridge {
	ctx, cancel := context.WithCancel(context.Background())
	return &probeBridge{link: link, endpoint: endpoint, context: ctx, cancel: cancel}
}

func (bridge *probeBridge) start() {
	bridge.running.Go(bridge.receive)
	bridge.running.Go(bridge.send)
}

func (bridge *probeBridge) receive() {
	frame := guestnet.NewBuffer()
	for {
		raw, err := guestnet.ReadPacket(bridge.link, frame)
		if errors.Is(err, io.EOF) || errors.Is(err, net.ErrClosed) || bridge.context.Err() != nil {
			return
		}
		if err != nil {
			bridge.fail(fmt.Errorf("read a stand-in guest packet: %w", err))
			return
		}
		incoming := stack.NewPacketBuffer(stack.PacketBufferOptions{Payload: buffer.MakeWithData(raw)})
		bridge.endpoint.InjectInbound(ipv4.ProtocolNumber, incoming)
		incoming.DecRef()
	}
}

func (bridge *probeBridge) send() {
	frame := guestnet.NewBuffer()
	for {
		outgoing := bridge.endpoint.ReadContext(bridge.context)
		if outgoing == nil {
			return
		}
		view := outgoing.ToView()
		written := copy(guestnet.Payload(frame), view.AsSlice())
		view.Release()
		outgoing.DecRef()
		if err := guestnet.WritePacket(bridge.link, frame, written); err != nil {
			if bridge.context.Err() == nil {
				bridge.fail(err)
			}
			return
		}
	}
}

func (bridge *probeBridge) fail(err error) {
	bridge.mu.Lock()
	defer bridge.mu.Unlock()
	bridge.failures = append(bridge.failures, err)
}

func (bridge *probeBridge) close() error {
	bridge.cancel()
	closeErr := bridge.link.Close()
	if errors.Is(closeErr, net.ErrClosed) {
		closeErr = nil
	}
	bridge.endpoint.Close()
	bridge.running.Wait()
	bridge.mu.Lock()
	defer bridge.mu.Unlock()
	return errors.Join(append(bridge.failures, closeErr)...)
}

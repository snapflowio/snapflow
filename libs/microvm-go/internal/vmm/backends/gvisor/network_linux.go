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

package gvisor

import (
	"bytes"
	"encoding/binary"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/netip"
	"os"
	"runtime"

	"github.com/vishvananda/netlink"
	"golang.org/x/sys/unix"
)

const (
	loopbackInterface     = "lo"
	sandboxInterface      = "eth0"
	sandboxPeer           = "eth0-peer"
	networkSocketType     = "unixpacket"
	networkSocketBuffer   = 4 << 20
	maximumPacketBytes    = 1 << 16
	macBytes              = 6
	ipv4Bytes             = 4
	ethernetHeaderBytes   = 14
	etherTypeOffset       = 12
	etherTypeIPv4         = 0x0800
	etherTypeARP          = 0x0806
	arpPacketBytes        = 28
	arpOperationOffset    = 6
	arpSenderMACOffset    = 8
	arpSenderIPOffset     = 14
	arpTargetMACOffset    = 18
	arpTargetIPOffset     = 24
	arpRequest            = 1
	arpReply              = 2
	threadNamespaceFormat = "/proc/%d/task/%d/ns/net"
)

type networkLink struct {
	device  *os.File
	network sandboxNetwork
	address netip.Addr
	logger  *slog.Logger
}

func connectNetwork(network *sandboxNetwork, logger *slog.Logger) (string, error) {
	if network == nil {
		return "", nil
	}
	address, err := netip.ParseAddr(network.Address)
	if err != nil {
		return "", fmt.Errorf("parse the guest address: %w", err)
	}
	device, err := openDevice(network.Device)
	if err != nil {
		return "", err
	}
	listener, err := net.ListenUnix(networkSocketType, &net.UnixAddr{Name: networkSocket, Net: networkSocketType})
	if err != nil {
		return "", errors.Join(fmt.Errorf("listen for the sandbox network: %w", err), device.Close())
	}
	link := &networkLink{device: device, network: *network, address: address, logger: logger}
	go link.serve(listener)
	return describeInterface(*network, address)
}

func openDevice(name string) (*os.File, error) {
	request, err := unix.NewIfreq(name)
	if err != nil {
		return nil, fmt.Errorf("name the guest TAP: %w", err)
	}
	request.SetUint16(unix.IFF_TAP | unix.IFF_NO_PI)
	descriptor, err := unix.Open(tunnelDevice, unix.O_RDWR|unix.O_CLOEXEC|unix.O_NONBLOCK, 0)
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", tunnelDevice, err)
	}
	if err := unix.IoctlIfreq(descriptor, unix.TUNSETIFF, request); err != nil {
		return nil, errors.Join(fmt.Errorf("attach to the guest TAP: %w", err), unix.Close(descriptor))
	}
	return os.NewFile(uintptr(descriptor), tunnelDevice), nil
}

func describeInterface(network sandboxNetwork, address netip.Addr) (string, error) {
	created := make(chan error, 1)
	var namespace string
	go func() {
		runtime.LockOSThread()
		if err := createInterface(network, address); err != nil {
			created <- err
			return
		}
		namespace = fmt.Sprintf(threadNamespaceFormat, os.Getpid(), unix.Gettid())
		created <- nil
		select {}
	}()
	if err := <-created; err != nil {
		return "", err
	}
	return namespace, nil
}

func createInterface(network sandboxNetwork, address netip.Addr) error {
	if err := unix.Unshare(unix.CLONE_NEWNET); err != nil {
		return fmt.Errorf("create the sandbox network namespace: %w", err)
	}
	attributes := netlink.NewLinkAttrs()
	attributes.Name, attributes.HardwareAddr = sandboxInterface, network.GuestMAC
	if err := netlink.LinkAdd(&netlink.Veth{LinkAttrs: attributes, PeerName: sandboxPeer}); err != nil {
		return fmt.Errorf("create the sandbox interface: %w", err)
	}
	link, err := netlink.LinkByName(sandboxInterface)
	if err != nil {
		return fmt.Errorf("find the sandbox interface: %w", err)
	}
	prefix := &net.IPNet{IP: address.AsSlice(), Mask: net.CIDRMask(network.PrefixBits, address.BitLen())}
	if err := netlink.AddrAdd(link, &netlink.Addr{IPNet: prefix}); err != nil {
		return fmt.Errorf("address the sandbox interface: %w", err)
	}
	loopback, err := netlink.LinkByName(loopbackInterface)
	if err != nil {
		return fmt.Errorf("find the sandbox loopback: %w", err)
	}
	for _, enabled := range []netlink.Link{loopback, link} {
		if err := netlink.LinkSetUp(enabled); err != nil {
			return fmt.Errorf("bring up %s: %w", enabled.Attrs().Name, err)
		}
	}
	gateway := net.ParseIP(network.Gateway)
	if gateway == nil {
		return fmt.Errorf("the gateway address %q is invalid", network.Gateway)
	}
	if err := netlink.RouteAdd(&netlink.Route{LinkIndex: link.Attrs().Index, Gw: gateway}); err != nil {
		return fmt.Errorf("route the sandbox interface: %w", err)
	}
	return nil
}

func (link *networkLink) serve(listener *net.UnixListener) {
	sandbox, err := listener.AcceptUnix()
	if err != nil {
		link.logger.Error("the sandbox network did not connect", "error", err)
		return
	}
	if err := listener.Close(); err != nil {
		link.logger.Warn("could not close the sandbox network listener", "error", err)
	}
	if err := errors.Join(sandbox.SetReadBuffer(networkSocketBuffer), sandbox.SetWriteBuffer(networkSocketBuffer)); err != nil {
		link.logger.Warn("could not size the sandbox network buffers", "error", err)
	}
	go func() {
		if err := link.send(sandbox); err != nil {
			link.logger.Info("the sandbox network stopped sending", "reason", err)
		}
	}()
	if err := link.receive(sandbox); err != nil {
		link.logger.Info("the sandbox network stopped receiving", "reason", err)
	}
}

func (link *networkLink) send(sandbox *net.UnixConn) error {
	frame := make([]byte, ethernetHeaderBytes+maximumPacketBytes)
	copy(frame, link.network.GatewayMAC)
	copy(frame[macBytes:], link.network.GuestMAC)
	binary.BigEndian.PutUint16(frame[etherTypeOffset:], etherTypeIPv4)
	for {
		size, err := sandbox.Read(frame[ethernetHeaderBytes:])
		if err != nil {
			return fmt.Errorf("read a packet from the sandbox: %w", err)
		}
		if _, err := link.device.Write(frame[:ethernetHeaderBytes+size]); err != nil {
			link.logger.Debug("the guest TAP refused a packet", "error", err)
		}
	}
}

func (link *networkLink) receive(sandbox *net.UnixConn) error {
	frame := make([]byte, ethernetHeaderBytes+maximumPacketBytes)
	for {
		size, err := link.device.Read(frame)
		if err != nil {
			return fmt.Errorf("read a frame from the guest TAP: %w", err)
		}
		if size <= ethernetHeaderBytes {
			continue
		}
		switch binary.BigEndian.Uint16(frame[etherTypeOffset:]) {
		case etherTypeIPv4:
			if _, err := sandbox.Write(frame[ethernetHeaderBytes:size]); err != nil {
				return fmt.Errorf("hand a packet to the sandbox: %w", err)
			}
		case etherTypeARP:
			if err := link.answer(frame[:size]); err != nil {
				return err
			}
		}
	}
}

func (link *networkLink) answer(frame []byte) error {
	question := frame[ethernetHeaderBytes:]
	if len(question) < arpPacketBytes || binary.BigEndian.Uint16(question[arpOperationOffset:]) != arpRequest {
		return nil
	}
	address := link.address.AsSlice()
	if !bytes.Equal(question[arpTargetIPOffset:arpTargetIPOffset+ipv4Bytes], address) {
		return nil
	}
	sender := question[arpSenderMACOffset : arpSenderMACOffset+macBytes]
	reply := bytes.Clone(frame[:ethernetHeaderBytes+arpPacketBytes])
	copy(reply, sender)
	copy(reply[macBytes:], link.network.GuestMAC)
	body := reply[ethernetHeaderBytes:]
	binary.BigEndian.PutUint16(body[arpOperationOffset:], arpReply)
	copy(body[arpTargetMACOffset:], sender)
	copy(body[arpTargetIPOffset:], question[arpSenderIPOffset:arpSenderIPOffset+ipv4Bytes])
	copy(body[arpSenderMACOffset:], link.network.GuestMAC)
	copy(body[arpSenderIPOffset:], address)
	if _, err := link.device.Write(reply); err != nil {
		return fmt.Errorf("answer an address request: %w", err)
	}
	return nil
}

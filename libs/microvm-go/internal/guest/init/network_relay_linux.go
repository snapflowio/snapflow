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
	"errors"
	"fmt"
	"net"
	"os"
	"sync"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/net"
	"github.com/vishvananda/netlink"
	"golang.org/x/sys/unix"
)

const tunnelDevicePath = "/dev/net/tun"

type networkRelay struct {
	device   *os.File
	listener net.Listener

	mu   sync.Mutex
	link net.Conn
}

func startNetworkRelay(platform guestconfig.Platform) error {
	device, err := openTunnel(guestnet.InterfaceName)
	if err != nil {
		return err
	}
	listener, err := guestcontrol.Listen(platform, guestnet.Port)
	if err != nil {
		return errors.Join(fmt.Errorf("listen for the network link: %w", err), device.Close())
	}
	relay := &networkRelay{device: device, listener: listener}
	go relay.accept()
	go relay.send()
	return nil
}

func openTunnel(name string) (*os.File, error) {
	request, err := unix.NewIfreq(name)
	if err != nil {
		return nil, fmt.Errorf("name the guest network device: %w", err)
	}
	request.SetUint16(unix.IFF_TUN | unix.IFF_NO_PI)
	descriptor, err := unix.Open(tunnelDevicePath, unix.O_RDWR|unix.O_CLOEXEC|unix.O_NONBLOCK, 0)
	if err != nil {
		return nil, fmt.Errorf("open %s: %w", tunnelDevicePath, err)
	}
	if err := unix.IoctlIfreq(descriptor, unix.TUNSETIFF, request); err != nil {
		return nil, errors.Join(fmt.Errorf("create the guest network device: %w", err), unix.Close(descriptor))
	}
	device := os.NewFile(uintptr(descriptor), tunnelDevicePath)
	link, err := netlink.LinkByName(name)
	if err != nil {
		return nil, errors.Join(fmt.Errorf("find the guest network device: %w", err), device.Close())
	}
	if err := netlink.LinkSetMTU(link, guestnet.MTU); err != nil {
		return nil, errors.Join(fmt.Errorf("size the guest network device: %w", err), device.Close())
	}
	return device, nil
}

func (relay *networkRelay) accept() {
	for {
		link, err := relay.listener.Accept()
		if err != nil {
			logging.Log("the guest network link listener stopped: %v", err)
			return
		}
		relay.replace(link)
		go relay.receive(link)
	}
}

func (relay *networkRelay) replace(link net.Conn) {
	relay.mu.Lock()
	previous := relay.link
	relay.link = link
	relay.mu.Unlock()
	if previous != nil {
		closeNetworkLink(previous)
	}
}

func (relay *networkRelay) current() net.Conn {
	relay.mu.Lock()
	defer relay.mu.Unlock()
	return relay.link
}

func (relay *networkRelay) receive(link net.Conn) {
	defer closeNetworkLink(link)
	buffer := guestnet.NewBuffer()
	for {
		packet, err := guestnet.ReadPacket(link, buffer)
		if err != nil {
			return
		}
		if _, err := relay.device.Write(packet); err != nil {
			logging.Log("the guest network device refused a packet: %v", err)
		}
	}
}

func (relay *networkRelay) send() {
	buffer := guestnet.NewBuffer()
	for {
		packetBytes, err := relay.device.Read(guestnet.Payload(buffer))
		if err != nil {
			logging.Log("the guest network device stopped: %v", err)
			return
		}
		link := relay.current()
		if link == nil {
			continue
		}
		if err := guestnet.WritePacket(link, buffer, packetBytes); err != nil {
			closeNetworkLink(link)
		}
	}
}

func closeNetworkLink(link net.Conn) {
	if err := link.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		logging.Log("could not close the guest network link: %v", err)
	}
}

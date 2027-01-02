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

package network

import (
	"context"
	"fmt"
	"net"
	"net/netip"
	"runtime"
	"slices"
	"strings"

	guestconfig "github.com/snapflowio/microvm-go/internal/guest/config"
	guestcontrol "github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/vishvananda/netlink"
	"github.com/vishvananda/netns"
	"golang.org/x/sys/unix"
)

const (
	containerInterfaceName = "eth0"
	messageQueueSysctl     = "fs.mqueue."
)

type Container struct {
	namespace netns.NsHandle
	address   netip.Addr
}

type createdNamespace struct {
	handle netns.NsHandle
	err    error
}

func createContainerNetwork() (*Container, error) {
	created := make(chan createdNamespace, 1)
	go func() {
		runtime.LockOSThread()
		handle, err := netns.New()
		created <- createdNamespace{handle: handle, err: err}
	}()
	namespace := <-created
	if namespace.err != nil {
		return nil, fmt.Errorf("create a network namespace: %w", namespace.err)
	}
	network := &Container{namespace: namespace.handle}
	if err := network.configure(func(handle *netlink.Handle) error {
		loopback, err := handle.LinkByName(LoopbackInterface)
		if err != nil {
			return fmt.Errorf("find the loopback interface: %w", err)
		}
		return handle.LinkSetUp(loopback)
	}); err != nil {
		return nil, err
	}
	return network, nil
}

func (network *Pod) attach(container *Container, bridge netlink.Link, name string, address netip.Addr) error {
	attributes := netlink.NewLinkAttrs()
	attributes.Name, attributes.MTU, attributes.MasterIndex = name, network.mtu, bridge.Attrs().Index
	veth := &netlink.Veth{LinkAttrs: attributes, PeerName: containerInterfaceName, PeerNamespace: netlink.NsFd(container.namespace)}
	if err := netlink.LinkAdd(veth); err != nil {
		return fmt.Errorf("create the interface pair: %w", err)
	}
	if err := netlink.LinkSetUp(veth); err != nil {
		return fmt.Errorf("bring up the pod side of the interface pair: %w", err)
	}
	if err := container.Run(func() error { return network.disableIPv6(containerInterfaceName) }); err != nil {
		return err
	}
	container.address = address
	return container.configure(func(handle *netlink.Handle) error {
		link, err := handle.LinkByName(containerInterfaceName)
		if err != nil {
			return fmt.Errorf("find the container interface: %w", err)
		}
		if err := handle.AddrAdd(link, network.interfaceAddress(address)); err != nil {
			return fmt.Errorf("address the container interface: %w", err)
		}
		if err := handle.LinkSetUp(link); err != nil {
			return fmt.Errorf("bring up the container interface: %w", err)
		}
		if err := handle.RouteAdd(&netlink.Route{LinkIndex: link.Attrs().Index, Gw: network.gateway.AsSlice()}); err != nil {
			return fmt.Errorf("route the container through the pod gateway: %w", err)
		}
		return nil
	})
}

func (network *Container) configure(operation func(*netlink.Handle) error) error {
	handle, err := netlink.NewHandleAt(network.namespace, unix.NETLINK_ROUTE)
	if err != nil {
		return fmt.Errorf("open the container network namespace: %w", err)
	}
	defer handle.Close()
	return operation(handle)
}

func (network *Container) Run(operation func() error) error {
	if network == nil {
		return operation()
	}
	outcome := make(chan error, 1)
	go func() {
		runtime.LockOSThread()
		if err := netns.Set(network.namespace); err != nil {
			outcome <- fmt.Errorf("join the container network namespace: %w", err)
			return
		}
		outcome <- operation()
	}()
	return <-outcome
}

func (network *Container) Dial(ctx context.Context, networkName, address string) (net.Conn, error) {
	var connection net.Conn
	err := network.Run(func() error {
		var dialErr error
		connection, dialErr = (&net.Dialer{}).DialContext(ctx, networkName, address)
		return dialErr
	})
	return connection, err
}

func (network *Container) listenEmbeddedResolver(ctx context.Context) (resolverSockets, error) {
	var sockets resolverSockets
	err := network.Run(func() error {
		var listenErr error
		sockets, listenErr = listenResolver(ctx, embeddedResolverAddress)
		return listenErr
	})
	return sockets, err
}

func (network *Container) HostnameAddress() string {
	if network == nil || !network.address.IsValid() {
		return guestcontrol.LocalHostnameAddress
	}
	return network.address.String()
}

func ipcSysctls() []string {
	return []string{"kernel.msgmax", "kernel.msgmnb", "kernel.msgmni", "kernel.sem", "kernel.shmall", "kernel.shmmax", "kernel.shmmni", "kernel.shm_rmid_forced"}
}

func ValidateSysctls(sysctls map[string]string) error {
	for key := range sysctls {
		switch {
		case slices.Contains(ipcSysctls(), key), strings.HasPrefix(key, messageQueueSysctl), strings.HasPrefix(key, guestconfig.NetworkSysctlPrefix):
		default:
			return fmt.Errorf("sysctl %q is not namespaced for this container", key)
		}
	}
	return nil
}

const ProcSysDirectory = "/proc/sys"

const SysctlKeySeparator = "."

const LoopbackInterface = "lo"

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
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/network/iptrules"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netlink"
	"golang.org/x/sys/unix"
)

const (
	podBridgeName       = "sfpod0"
	podSubnet           = "10.213.0.0/24"
	podVethPrefix       = "sfveth"
	sysctlEnabled       = "1"
	sysctlDisabled      = "0"
	forwardingSysctl    = "net/ipv4/ip_forward"
	bridgeFilterSysctl  = "net/bridge/bridge-nf-call-iptables"
	disableIPv6Template = "net/ipv6/conf/%s/disable_ipv6"
)

type podNetwork struct {
	subnet     netip.Prefix
	gateway    netip.Addr
	mtu        int
	containers map[string]*containerNetwork
	resolver   *podResolver
	platform   guestconfig.Platform
}

func startPodNetwork(ctx context.Context, platform guestconfig.Platform, cfg *guestconfig.Boot) (*podNetwork, error) {
	if !cfg.Pod.NetworkIsolated() {
		return nil, nil
	}
	uplink, err := uplinkLink()
	if err != nil {
		return nil, fmt.Errorf("find the uplink of the pod network: %w", err)
	}
	subnet := netip.MustParsePrefix(podSubnet)
	network := &podNetwork{
		subnet: subnet, gateway: subnet.Addr().Next(), mtu: uplink.Attrs().MTU,
		containers: make(map[string]*containerNetwork, len(cfg.Pod.Containers)), platform: platform,
	}
	if err := network.connect(cfg.Pod.Containers); err != nil {
		return nil, err
	}
	if err := network.applyRules(uplink.Attrs().Name, cfg); err != nil {
		return nil, err
	}
	server, err := machineResolver(cfg)
	if err != nil {
		return nil, err
	}
	sockets, err := network.resolverSockets(ctx)
	if err != nil {
		return nil, err
	}
	network.resolver = startPodResolver(server, newPodNames(cfg.Pod, network.containers), sockets)
	return network, nil
}

func (network *podNetwork) resolverSockets(ctx context.Context) ([]resolverSockets, error) {
	gateway, err := listenResolver(ctx, network.gateway.String())
	if err != nil {
		return nil, err
	}
	all := []resolverSockets{gateway}
	seen := make(map[*containerNetwork]bool, len(network.containers))
	for name, container := range network.containers {
		if seen[container] || !container.address.IsValid() {
			continue
		}
		seen[container] = true
		embedded, err := container.listenEmbeddedResolver(ctx)
		if err != nil {
			return nil, errors.Join(fmt.Errorf("serve DNS inside container %q: %w", name, err), closeResolverSockets(all))
		}
		all = append(all, embedded)
	}
	return all, nil
}

func (network *podNetwork) container(name string) *containerNetwork {
	if network == nil {
		return nil
	}
	return network.containers[name]
}

func (network *podNetwork) connect(containers []guestconfig.ContainerConfig) error {
	bridge, err := network.createBridge()
	if err != nil {
		return err
	}
	address := network.gateway
	for index, container := range containers {
		if _, joins := microvm.JoinedContainer(container.NetworkMode); joins {
			continue
		}
		created, err := createContainerNetwork()
		if err != nil {
			return fmt.Errorf("create the network of container %q: %w", container.Name, err)
		}
		network.containers[container.Name] = created
		if container.NetworkMode == microvm.ContainerNetworkNone {
			continue
		}
		address = address.Next()
		if err := network.attach(created, bridge, podVethPrefix+strconv.Itoa(index), address); err != nil {
			return fmt.Errorf("connect container %q to the pod network: %w", container.Name, err)
		}
	}
	for _, container := range containers {
		if peer, joins := microvm.JoinedContainer(container.NetworkMode); joins {
			network.containers[container.Name] = network.containers[peer]
		}
	}
	return nil
}

func (network *podNetwork) createBridge() (netlink.Link, error) {
	if err := writeSysctl(forwardingSysctl, sysctlEnabled); err != nil {
		return nil, err
	}
	if !network.platform.HostProvided {
		if err := writeSysctl(bridgeFilterSysctl, sysctlDisabled); err != nil {
			return nil, err
		}
	}
	attributes := netlink.NewLinkAttrs()
	attributes.Name, attributes.MTU = podBridgeName, network.mtu
	bridge := &netlink.Bridge{LinkAttrs: attributes}
	if err := netlink.LinkAdd(bridge); err != nil {
		return nil, fmt.Errorf("create the pod bridge: %w", err)
	}
	if err := network.disableIPv6(podBridgeName); err != nil {
		return nil, err
	}
	if err := netlink.AddrAdd(bridge, network.interfaceAddress(network.gateway)); err != nil {
		return nil, fmt.Errorf("address the pod bridge: %w", err)
	}
	if err := netlink.LinkSetUp(bridge); err != nil {
		return nil, fmt.Errorf("bring up the pod bridge: %w", err)
	}
	return bridge, nil
}

func (network *podNetwork) disableIPv6(link string) error {
	if network.platform.HostProvided {
		return nil
	}
	return writeSysctl(fmt.Sprintf(disableIPv6Template, link), sysctlEnabled)
}

func (network *podNetwork) interfaceAddress(address netip.Addr) *netlink.Addr {
	return &netlink.Addr{IPNet: &net.IPNet{IP: address.AsSlice(), Mask: net.CIDRMask(network.subnet.Bits(), address.BitLen())}}
}

func (network *podNetwork) applyRules(uplink string, cfg *guestconfig.Boot) error {
	guestIP, err := netip.ParseAddr(cfg.GuestIP)
	if err != nil {
		return fmt.Errorf("parse the guest address %q: %w", cfg.GuestIP, err)
	}
	ports := make([]nftrules.PodPort, 0, len(cfg.Pod.Ports))
	for _, port := range cfg.Pod.Ports {
		target := network.containers[port.Container]
		if target == nil || !target.address.IsValid() {
			return fmt.Errorf("port %d is exposed on container %q, which is not on the pod network", port.ContainerPort, port.Container)
		}
		protocol := byte(unix.IPPROTO_TCP)
		if port.Protocol == microvm.PortUDP {
			protocol = unix.IPPROTO_UDP
		}
		ports = append(ports, nftrules.PodPort{
			Protocol: protocol, GuestPort: uint16(port.GuestPort),
			Target: netip.AddrPortFrom(target.address, uint16(port.ContainerPort)),
		})
	}
	pod := nftrules.Pod{
		Bridge: podBridgeName, Uplink: uplink, Subnet: network.subnet, Gateway: network.gateway, GuestIP: guestIP, Ports: ports,
	}
	if network.platform.HostProvided {
		return iptrules.ApplyPod(pod)
	}
	return nftrules.ApplyPod(pod)
}

func (network *podNetwork) resolverContent(container string, searchDomains []string) []byte {
	if !network.containers[container].address.IsValid() {
		return nil
	}
	return resolverFile(network.gateway.String(), searchDomains)
}

func writeSysctl(key, value string) error {
	if err := os.WriteFile(filepath.Join(procSysDirectory, key), []byte(value), fileio.SharedFile); err != nil {
		return fmt.Errorf("set sysctl %s: %w", strings.ReplaceAll(key, "/", sysctlKeySeparator), err)
	}
	return nil
}

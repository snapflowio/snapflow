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
	"fmt"
	"net"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/net"
	"github.com/vishvananda/netlink"
)

const (
	baseResolverPath   = "/etc/resolv.conf"
	resolverNameserver = "nameserver "
	resolverSearch     = "search "
)

func configureNetwork(platform guestconfig.Platform, cfg *guestconfig.Boot) error {
	loopback, err := netlink.LinkByName("lo")
	if err != nil {
		return fmt.Errorf("find guest loopback: %w", err)
	}
	if err := netlink.LinkSetUp(loopback); err != nil {
		return fmt.Errorf("bring up guest loopback: %w", err)
	}
	if cfg.NetworkMode == "" {
		return nil
	}

	switch cfg.NetworkMode {
	case guestconfig.NetworkModeStatic:
	case guestconfig.NetworkModeRelayed:
		if err := startNetworkRelay(platform); err != nil {
			return err
		}
	default:
		return fmt.Errorf("unsupported guest network mode %q", cfg.NetworkMode)
	}

	link, err := uplinkLink()
	if err != nil {
		return err
	}
	if err := netlink.LinkSetUp(link); err != nil {
		return fmt.Errorf("bring up guest link %s: %w", link.Attrs().Name, err)
	}
	return configureStaticNetwork(link, cfg)
}

func configureStaticNetwork(link netlink.Link, cfg *guestconfig.Boot) error {
	if cfg.GuestIP == "" || cfg.GuestGW == "" || cfg.GuestCIDR <= 0 {
		return fmt.Errorf("static network configuration is incomplete")
	}

	address := fmt.Sprintf("%s/%d", cfg.GuestIP, cfg.GuestCIDR)
	addr, err := netlink.ParseAddr(address)
	if err != nil {
		return fmt.Errorf("parse guest address %s: %w", address, err)
	}
	if err := netlink.AddrReplace(link, addr); err != nil {
		return fmt.Errorf("add guest address: %w", err)
	}
	gateway := net.ParseIP(cfg.GuestGW)
	if gateway == nil {
		return fmt.Errorf("invalid gateway %q", cfg.GuestGW)
	}
	route := &netlink.Route{LinkIndex: link.Attrs().Index, Gw: gateway}
	if err := netlink.RouteReplace(route); err != nil {
		return fmt.Errorf("add default route: %w", err)
	}

	resolver, err := machineResolverFile(cfg)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(baseResolverPath), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create resolv.conf directory: %w", err)
	}
	if err := os.WriteFile(baseResolverPath, resolver, fileio.SharedFile); err != nil {
		return fmt.Errorf("write resolv.conf: %w", err)
	}
	return nil
}

func machineResolverFile(cfg *guestconfig.Boot) ([]byte, error) {
	if cfg.NetworkMode == "" {
		return nil, nil
	}
	server, err := machineResolver(cfg)
	if err != nil {
		return nil, err
	}
	return resolverFile(server.String(), cfg.Pod.SearchDomains), nil
}

func machineResolver(cfg *guestconfig.Boot) (net.IP, error) {
	dns := cfg.GuestDNS
	if dns == "" {
		dns = cfg.GuestGW
	}
	server := net.ParseIP(dns)
	if server == nil {
		return nil, fmt.Errorf("network configuration did not provide a DNS server")
	}
	return server, nil
}

func resolverFile(server string, searchDomains []string) []byte {
	content := resolverNameserver + server + "\n"
	if len(searchDomains) > 0 {
		content = resolverSearch + strings.Join(searchDomains, " ") + "\n" + content
	}
	return []byte(content)
}

func uplinkLink() (netlink.Link, error) {
	link, err := netlink.LinkByName(guestnet.InterfaceName)
	if err != nil {
		return firstEthernetLink()
	}
	return link, nil
}

func firstEthernetLink() (netlink.Link, error) {
	links, err := netlink.LinkList()
	if err != nil {
		return nil, fmt.Errorf("list guest links: %w", err)
	}
	for _, link := range links {
		attrs := link.Attrs()
		if attrs == nil || attrs.Name == "lo" {
			continue
		}
		return link, nil
	}
	return nil, fmt.Errorf("no guest ethernet link found")
}

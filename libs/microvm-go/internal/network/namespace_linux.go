// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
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
	"errors"
	"fmt"
	"net"
	"net/netip"
	"os"
	"path/filepath"
	"runtime"
	"strconv"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/vishvananda/netlink"
	"github.com/vishvananda/netns"
	"golang.org/x/sys/unix"
)

const (
	sysctlRoot              = "/proc/sys"
	sysctlFileMode          = 0o644
	namespaceDirMode        = 0o755
	namespacePinMode        = 0o444
	procRoot                = "/proc"
	processNetworkNamespace = "ns/net"
	noNamespaceOwner        = 0
	LoopbackInterface       = "lo"
	tunDevice               = "/dev/net/tun"
	enabled                 = "1"
	disabled                = "0"
)

func namespaceSysctls() map[string]string {
	return map[string]string{
		"net/ipv4/ip_forward":                enabled,
		"net/ipv4/conf/all/rp_filter":        enabled,
		"net/ipv4/conf/default/rp_filter":    enabled,
		"net/ipv4/conf/all/accept_local":     disabled,
		"net/ipv4/conf/all/send_redirects":   disabled,
		"net/ipv6/conf/all/disable_ipv6":     enabled,
		"net/ipv6/conf/default/disable_ipv6": enabled,
	}
}

func InNamespace(ns netns.NsHandle, fn func() error) error {
	runtime.LockOSThread()
	origin, err := netns.Get()
	if err != nil {
		runtime.UnlockOSThread()
		return fmt.Errorf("read current network namespace: %w", err)
	}
	defer origin.Close()
	if err := netns.Set(ns); err != nil {
		runtime.UnlockOSThread()
		return fmt.Errorf("join sandbox network namespace: %w", err)
	}
	result := fn()
	if err := netns.Set(origin); err != nil {
		return errors.Join(result, fmt.Errorf("return to the original network namespace: %w", err))
	}
	runtime.UnlockOSThread()
	return result
}

func CreateNamespace(name string) (netns.NsHandle, error) {
	if err := os.MkdirAll(namespaceDirectory, namespaceDirMode); err != nil {
		return netns.None(), fmt.Errorf("create network namespace directory: %w", err)
	}
	runtime.LockOSThread()
	origin, err := netns.Get()
	if err != nil {
		runtime.UnlockOSThread()
		return netns.None(), fmt.Errorf("read current network namespace: %w", err)
	}
	defer origin.Close()
	created, createErr := netns.NewNamed(name)
	if err := netns.Set(origin); err != nil {
		return netns.None(), errors.Join(createErr, fmt.Errorf("return to the original network namespace: %w", err))
	}
	runtime.UnlockOSThread()
	if createErr != nil {
		return netns.None(), fmt.Errorf("create network namespace %s: %w", name, createErr)
	}
	return created, nil
}

func openNamespace(name string, owner int) (netns.NsHandle, error) {
	ns, err := netns.GetFromName(name)
	switch {
	case err == nil:
		live, liveErr := isNetworkNamespace(ns)
		if live || liveErr != nil {
			return closeUnless(ns, live, liveErr)
		}
		if err := ns.Close(); err != nil {
			return netns.None(), fmt.Errorf("close stale network namespace pin %s: %w", name, err)
		}
	case !errors.Is(err, os.ErrNotExist):
		return netns.None(), fmt.Errorf("open network namespace %s: %w", name, err)
	}
	if err := fileio.Remove(NamespacePath(name), "stale network namespace pin "+name); err != nil {
		return netns.None(), err
	}
	if owner > 0 {
		return pinNamespace(name, owner)
	}
	return CreateNamespace(name)
}

func closeUnless(ns netns.NsHandle, keep bool, err error) (netns.NsHandle, error) {
	if keep {
		return ns, nil
	}
	return netns.None(), errors.Join(err, ns.Close())
}

func isNetworkNamespace(ns netns.NsHandle) (bool, error) {
	var stat unix.Statfs_t
	if err := unix.Fstatfs(int(ns), &stat); err != nil {
		return false, fmt.Errorf("inspect network namespace pin: %w", err)
	}
	return stat.Type == unix.NSFS_MAGIC, nil
}

func pinNamespace(name string, owner int) (netns.NsHandle, error) {
	if err := os.MkdirAll(namespaceDirectory, namespaceDirMode); err != nil {
		return netns.None(), fmt.Errorf("create network namespace directory: %w", err)
	}
	path := NamespacePath(name)
	file, err := os.OpenFile(path, os.O_RDONLY|os.O_CREATE|os.O_EXCL, namespacePinMode)
	if err != nil {
		return netns.None(), fmt.Errorf("create network namespace pin %s: %w", name, err)
	}
	if err := file.Close(); err != nil {
		return netns.None(), fmt.Errorf("create network namespace pin %s: %w", name, err)
	}
	source := filepath.Join(procRoot, strconv.Itoa(owner), processNetworkNamespace)
	if err := unix.Mount(source, path, "", unix.MS_BIND, ""); err != nil {
		return netns.None(), errors.Join(
			fmt.Errorf("adopt the network namespace of microVM process %d as %s: %w", owner, name, err),
			os.Remove(path),
		)
	}
	ns, err := netns.GetFromPath(path)
	if err != nil {
		return netns.None(), errors.Join(
			fmt.Errorf("open adopted network namespace %s: %w", name, err),
			DeleteNamespace(name),
		)
	}
	return ns, nil
}

func DeleteNamespace(name string) error {
	path := NamespacePath(name)
	if err := unix.Unmount(path, unix.MNT_DETACH); err != nil && !errors.Is(err, unix.EINVAL) && !errors.Is(err, unix.ENOENT) {
		return fmt.Errorf("delete network namespace %s: %w", name, err)
	}
	return fileio.Remove(path, "network namespace pin "+name)
}

func wireNamespace(ns netns.NsHandle, owner tapOwner, allocation addressing.Allocation) error {
	machineAddress, err := PointToPoint(allocation.TransitMachine, addressing.TransitPairBits)
	if err != nil {
		return err
	}
	sandboxAddress, err := PointToPoint(allocation.TransitInstance, addressing.TransitPairBits)
	if err != nil {
		return err
	}
	gatewayAddress, err := PointToPoint(allocation.Gateway, addressing.GuestPrefixBits)
	if err != nil {
		return err
	}
	veth := &netlink.Veth{
		LinkAttrs:     netlink.LinkAttrs{Name: allocation.MachineVeth},
		PeerName:      addressing.NamespaceUplink,
		PeerNamespace: netlink.NsFd(int(ns)),
	}
	if err := netlink.LinkAdd(veth); err != nil && !errors.Is(err, unix.EEXIST) {
		return fmt.Errorf("create sandbox veth pair: %w", err)
	}
	if err := ConfigureLink(nil, allocation.MachineVeth, machineAddress); err != nil {
		return err
	}
	handle, err := netlink.NewHandleAt(ns)
	if err != nil {
		return fmt.Errorf("open sandbox namespace netlink handle: %w", err)
	}
	defer handle.Close()
	if err := ConfigureLink(handle, LoopbackInterface, nil); err != nil {
		return err
	}
	if err := ConfigureLink(handle, addressing.NamespaceUplink, sandboxAddress); err != nil {
		return err
	}
	gateway, err := netip.ParseAddr(allocation.TransitMachine)
	if err != nil {
		return fmt.Errorf("parse transit gateway: %w", err)
	}
	if err := handle.RouteReplace(&netlink.Route{Gw: net.IP(gateway.AsSlice())}); err != nil {
		return fmt.Errorf("route sandbox traffic to the machine: %w", err)
	}
	return InNamespace(ns, func() error { return wireTAP(owner, allocation, gatewayAddress) })
}

func wireTAP(owner tapOwner, allocation addressing.Allocation, gateway *netlink.Addr) error {
	if err := createTAP(owner); err != nil {
		return err
	}
	if err := ConfigureLink(nil, addressing.TAPName, gateway); err != nil {
		return err
	}
	if err := pinGuestNeighbor(allocation); err != nil {
		return err
	}
	return writeSysctls(namespaceSysctls())
}

func pinGuestNeighbor(allocation addressing.Allocation) error {
	link, err := netlink.LinkByName(addressing.TAPName)
	if err != nil {
		return fmt.Errorf("find guest TAP: %w", err)
	}
	address, err := net.ParseMAC(allocation.MAC)
	if err != nil {
		return fmt.Errorf("parse the guest MAC: %w", err)
	}
	if err := netlink.NeighSet(&netlink.Neigh{
		LinkIndex: link.Attrs().Index, Family: netlink.FAMILY_V4, State: netlink.NUD_PERMANENT,
		IP: net.ParseIP(allocation.IP), HardwareAddr: address,
	}); err != nil {
		return fmt.Errorf("pin the guest address to its MAC: %w", err)
	}
	return nil
}

type tapOwner struct {
	uid uint32
	gid uint32
}

func (m *Manager) tapOwner(instanceID string) (tapOwner, error) {
	if m.config.TAPOwner == nil {
		return tapOwner{}, nil
	}
	uid, gid, err := m.config.TAPOwner(instanceID)
	if err != nil {
		return tapOwner{}, fmt.Errorf("resolve TAP owner: %w", err)
	}
	return tapOwner{uid: uid, gid: gid}, nil
}

func createTAP(owner tapOwner) error {
	if _, err := netlink.LinkByName(addressing.TAPName); err == nil {
		return nil
	}
	tap := &netlink.Tuntap{
		LinkAttrs: netlink.LinkAttrs{Name: addressing.TAPName},
		Mode:      netlink.TUNTAP_MODE_TAP,
		Owner:     owner.uid,
		Group:     owner.gid,
	}
	if err := netlink.LinkAdd(tap); err != nil {
		return fmt.Errorf("create guest TAP: %w", err)
	}
	address, err := net.ParseMAC(addressing.GatewayMAC)
	if err != nil {
		return fmt.Errorf("parse the gateway MAC: %w", err)
	}
	if err := netlink.LinkSetHardwareAddr(tap, address); err != nil {
		return fmt.Errorf("set the MAC of the guest TAP: %w", err)
	}
	return nil
}

func setTAPOwner(namespace string, owner tapOwner) error {
	ns, err := netns.GetFromName(namespace)
	if err != nil {
		return fmt.Errorf("open network namespace %s: %w", namespace, err)
	}
	defer ns.Close()
	return InNamespace(ns, func() error {
		fd, err := unix.Open(tunDevice, unix.O_RDWR|unix.O_CLOEXEC, 0)
		if err != nil {
			return fmt.Errorf("open %s: %w", tunDevice, err)
		}
		ownErr := ownTAP(fd, owner)
		if err := unix.Close(fd); err != nil {
			return errors.Join(ownErr, fmt.Errorf("close %s: %w", tunDevice, err))
		}
		return ownErr
	})
}

func ownTAP(fd int, owner tapOwner) error {
	request, err := unix.NewIfreq(addressing.TAPName)
	if err != nil {
		return fmt.Errorf("name the guest TAP: %w", err)
	}
	request.SetUint16(unix.IFF_TAP | unix.IFF_NO_PI)
	if err := unix.IoctlIfreq(fd, unix.TUNSETIFF, request); err != nil {
		return fmt.Errorf("attach to the guest TAP: %w", err)
	}
	if err := unix.IoctlSetInt(fd, unix.TUNSETOWNER, int(owner.uid)); err != nil {
		return fmt.Errorf("hand the guest TAP to uid %d: %w", owner.uid, err)
	}
	if err := unix.IoctlSetInt(fd, unix.TUNSETGROUP, int(owner.gid)); err != nil {
		return fmt.Errorf("hand the guest TAP to gid %d: %w", owner.gid, err)
	}
	return nil
}

func ConfigureLink(handle *netlink.Handle, name string, address *netlink.Addr) error {
	if handle == nil {
		handle = &netlink.Handle{}
	}
	link, err := handle.LinkByName(name)
	if err != nil {
		return fmt.Errorf("find link %s: %w", name, err)
	}
	if address != nil {
		if err := handle.AddrReplace(link, address); err != nil {
			return fmt.Errorf("address link %s: %w", name, err)
		}
	}
	if err := handle.LinkSetUp(link); err != nil {
		return fmt.Errorf("bring link %s up: %w", name, err)
	}
	return nil
}

func PointToPoint(address string, bits int) (*netlink.Addr, error) {
	parsed, err := netip.ParseAddr(address)
	if err != nil || !parsed.Is4() {
		return nil, fmt.Errorf("invalid IPv4 address %q", address)
	}
	return &netlink.Addr{IPNet: &net.IPNet{IP: net.IP(parsed.AsSlice()), Mask: net.CIDRMask(bits, addressing.IPv4Bits)}}, nil
}

func writeSysctls(values map[string]string) error {
	for key, value := range values {
		if err := os.WriteFile(filepath.Join(sysctlRoot, key), []byte(value), sysctlFileMode); err != nil {
			return fmt.Errorf("set sysctl %s: %w", key, err)
		}
	}
	return nil
}

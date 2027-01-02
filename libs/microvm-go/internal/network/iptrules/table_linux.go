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

package iptrules

import (
	"encoding/binary"
	"errors"
	"fmt"
	"net"
	"net/netip"

	"golang.org/x/sys/unix"
	"gvisor.dev/gvisor/pkg/abi/linux"
)

const (
	structureAlignment = 8
	errorTargetName    = "ERROR"
	verdictDrop        = -linux.NF_DROP - 1
	verdictAccept      = -linux.NF_ACCEPT - 1
)

type structure interface {
	SizeBytes() int
	MarshalBytes(destination []byte) []byte
}

type extension struct {
	name     string
	revision uint8
	body     []byte
}

type rule struct {
	packet  linux.IPTIP
	matches []extension
	target  extension
}

type chain struct {
	hook  int
	rules []rule
}

func replaceTable(name string, chains []chain) (returnErr error) {
	socket, err := unix.Socket(unix.AF_INET, unix.SOCK_RAW|unix.SOCK_CLOEXEC, unix.IPPROTO_RAW)
	if err != nil {
		return fmt.Errorf("open a firewall socket: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, unix.Close(socket)) }()
	if err := unix.SetsockoptString(socket, unix.IPPROTO_IP, linux.IPT_SO_SET_REPLACE, string(encodeTable(name, chains))); err != nil {
		return fmt.Errorf("replace the %s table: %w", name, err)
	}
	return nil
}

func encodeTable(name string, chains []chain) []byte {
	var header linux.IPTReplace
	copy(header.Name[:], name)
	var entries []byte
	add := func(added rule) {
		entries = append(entries, added.encode()...)
		header.NumEntries++
	}
	for _, chain := range chains {
		header.ValidHooks |= 1 << chain.hook
		header.HookEntry[chain.hook] = uint32(len(entries))
		for _, added := range chain.rules {
			add(added)
		}
		header.Underflow[chain.hook] = uint32(len(entries))
		add(rule{target: verdict(verdictAccept)})
	}
	var message linux.ErrorName
	copy(message[:], errorTargetName)
	add(rule{target: extension{name: errorTargetName, body: marshal(&message)}})
	header.Size = uint32(len(entries))
	return append(marshal(&header), entries...)
}

func (encoding rule) encode() []byte {
	var extensions []byte
	for _, match := range encoding.matches {
		extensions = append(extensions, match.encode()...)
	}
	targetOffset := linux.SizeOfIPTEntry + len(extensions)
	extensions = append(extensions, encoding.target.encode()...)
	return append(marshal(&linux.IPTEntry{
		IP: encoding.packet, TargetOffset: uint16(targetOffset), NextOffset: uint16(linux.SizeOfIPTEntry + len(extensions)),
	}), extensions...)
}

func (encoding extension) encode() []byte {
	size := (linux.SizeOfXTEntryTarget + len(encoding.body) + structureAlignment - 1) / structureAlignment * structureAlignment
	header := linux.XTEntryTarget{TargetSize: uint16(size), Revision: encoding.revision}
	copy(header.Name[:], encoding.name)
	encoded := make([]byte, size)
	copy(header.MarshalBytes(encoded), encoding.body)
	return encoded
}

func marshal(value structure) []byte {
	encoded := make([]byte, value.SizeBytes())
	value.MarshalBytes(encoded)
	return encoded
}

func verdict(value int32) extension {
	return extension{body: binary.NativeEndian.AppendUint32(nil, uint32(value))}
}

func interfaceName(name string) (encoded, mask [linux.IFNAMSIZ]byte) {
	copy(encoded[:], name)
	for index := range len(name) + 1 {
		mask[index] = 0xff
	}
	return encoded, mask
}

func prefixMatch(prefix netip.Prefix) (address, mask linux.InetAddr) {
	copy(mask[:], net.CIDRMask(prefix.Bits(), prefix.Addr().BitLen()))
	return prefix.Masked().Addr().As4(), mask
}

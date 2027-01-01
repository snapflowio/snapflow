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
)

const (
	tableNameBytes     = 32
	hookCount          = 5
	interfaceNameBytes = unix.IFNAMSIZ
	targetNameBytes    = 29
	errorNameBytes     = 30
	structureAlignment = 8
	replaceTableOption = 64
	entryHeaderBytes   = 112
	targetHeaderBytes  = 32
	errorTargetName    = "ERROR"
	verdictDrop        = -1
	verdictAccept      = -2
)

type hook int

const (
	hookPrerouting  hook = 0
	hookInput       hook = 1
	hookForward     hook = 2
	hookOutput      hook = 3
	hookPostrouting hook = 4
)

type replaceHeader struct {
	Name         [tableNameBytes]byte
	ValidHooks   uint32
	EntryCount   uint32
	Size         uint32
	HookEntries  [hookCount]uint32
	Underflows   [hookCount]uint32
	CounterCount uint32
	Counters     uint64
}

type packetMatch struct {
	Source          [net.IPv4len]byte
	Destination     [net.IPv4len]byte
	SourceMask      [net.IPv4len]byte
	DestinationMask [net.IPv4len]byte
	Input           [interfaceNameBytes]byte
	Output          [interfaceNameBytes]byte
	InputMask       [interfaceNameBytes]byte
	OutputMask      [interfaceNameBytes]byte
	Protocol        uint16
	Flags           uint8
	Inverse         uint8
}

type entryHeader struct {
	Match        packetMatch
	Cache        uint32
	TargetOffset uint16
	NextOffset   uint16
	Comeback     uint32
	Packets      uint64
	Bytes        uint64
}

type extensionHeader struct {
	Size     uint16
	Name     [targetNameBytes]byte
	Revision uint8
}

type extension struct {
	name     string
	revision uint8
	body     any
}

type rule struct {
	packet  packetMatch
	matches []extension
	target  extension
}

type chain struct {
	hook  hook
	rules []rule
}

func replaceTable(name string, chains []chain) (returnErr error) {
	encoded, err := encodeTable(name, chains)
	if err != nil {
		return fmt.Errorf("encode the %s table: %w", name, err)
	}
	socket, err := unix.Socket(unix.AF_INET, unix.SOCK_RAW|unix.SOCK_CLOEXEC, unix.IPPROTO_RAW)
	if err != nil {
		return fmt.Errorf("open a firewall socket: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, unix.Close(socket)) }()
	if err := unix.SetsockoptString(socket, unix.IPPROTO_IP, replaceTableOption, string(encoded)); err != nil {
		return fmt.Errorf("replace the %s table: %w", name, err)
	}
	return nil
}

func encodeTable(name string, chains []chain) ([]byte, error) {
	var header replaceHeader
	copy(header.Name[:], name)
	var entries []byte
	add := func(added rule) error {
		encoded, err := added.encode()
		if err != nil {
			return err
		}
		entries = append(entries, encoded...)
		header.EntryCount++
		return nil
	}
	for _, chain := range chains {
		header.ValidHooks |= 1 << chain.hook
		header.HookEntries[chain.hook] = uint32(len(entries))
		for _, added := range chain.rules {
			if err := add(added); err != nil {
				return nil, err
			}
		}
		header.Underflows[chain.hook] = uint32(len(entries))
		if err := add(rule{target: verdict(verdictAccept)}); err != nil {
			return nil, err
		}
	}
	var message [errorNameBytes]byte
	copy(message[:], errorTargetName)
	if err := add(rule{target: extension{name: errorTargetName, body: message}}); err != nil {
		return nil, err
	}
	header.Size = uint32(len(entries))
	encoded, err := binary.Append(nil, binary.NativeEndian, header)
	if err != nil {
		return nil, err
	}
	return append(encoded, entries...), nil
}

func (encoding rule) encode() ([]byte, error) {
	var matches []byte
	for _, match := range encoding.matches {
		encoded, err := match.encode()
		if err != nil {
			return nil, err
		}
		matches = append(matches, encoded...)
	}
	target, err := encoding.target.encode()
	if err != nil {
		return nil, err
	}
	targetOffset := entryHeaderBytes + len(matches)
	encoded, err := binary.Append(nil, binary.NativeEndian, entryHeader{
		Match: encoding.packet, TargetOffset: uint16(targetOffset), NextOffset: uint16(targetOffset + len(target)),
	})
	if err != nil {
		return nil, err
	}
	return append(append(encoded, matches...), target...), nil
}

func (encoding extension) encode() ([]byte, error) {
	body, err := binary.Append(nil, binary.NativeEndian, encoding.body)
	if err != nil {
		return nil, fmt.Errorf("encode %q: %w", encoding.name, err)
	}
	size := (targetHeaderBytes + len(body) + structureAlignment - 1) / structureAlignment * structureAlignment
	header := extensionHeader{Size: uint16(size), Revision: encoding.revision}
	copy(header.Name[:], encoding.name)
	encoded, err := binary.Append(make([]byte, 0, size), binary.NativeEndian, header)
	if err != nil {
		return nil, err
	}
	encoded = append(encoded, body...)
	return encoded[:size], nil
}

func verdict(value int32) extension {
	return extension{body: value}
}

func interfaceName(name string) (encoded, mask [interfaceNameBytes]byte) {
	copy(encoded[:], name)
	for index := range len(name) + 1 {
		mask[index] = 0xff
	}
	return encoded, mask
}

func prefixMatch(prefix netip.Prefix) (address, mask [net.IPv4len]byte) {
	copy(mask[:], net.CIDRMask(prefix.Bits(), prefix.Addr().BitLen()))
	return prefix.Masked().Addr().As4(), mask
}

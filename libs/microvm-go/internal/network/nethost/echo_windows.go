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

package nethost

import (
	"context"
	"encoding/binary"
	"errors"
	"fmt"
	"net/netip"
	"time"
	"unsafe"

	"golang.org/x/sys/windows"
)

const (
	icmpLibrary         = "iphlpapi.dll"
	icmpCreateProcedure = "IcmpCreateFile"
	icmpCloseProcedure  = "IcmpCloseHandle"
	icmpSendProcedure   = "IcmpSendEcho"
	icmpErrorBytes      = 8
	icmpStatusSuccess   = 0
)

type echoReply struct {
	Address       uint32
	Status        uint32
	RoundTripTime uint32
	DataSize      uint16
	Reserved      uint16
	Data          *byte
	TTL           uint8
	TOS           uint8
	Flags         uint8
	OptionsSize   uint8
	OptionsData   *byte
}

func echo(_ context.Context, destination netip.Addr, payload []byte, timeout time.Duration) (_ []byte, returnErr error) {
	library := windows.NewLazySystemDLL(icmpLibrary)
	handle, _, err := library.NewProc(icmpCreateProcedure).Call()
	if windows.Handle(handle) == windows.InvalidHandle {
		return nil, fmt.Errorf("open an ICMP handle: %w", err)
	}
	defer func() {
		if closed, _, err := library.NewProc(icmpCloseProcedure).Call(handle); closed == 0 {
			returnErr = errors.Join(returnErr, fmt.Errorf("close an ICMP handle: %w", err))
		}
	}()
	address := destination.As4()
	buffer := make([]byte, int(unsafe.Sizeof(echoReply{}))+len(payload)+icmpErrorBytes)
	replies, _, err := library.NewProc(icmpSendProcedure).Call(
		handle, uintptr(binary.NativeEndian.Uint32(address[:])),
		uintptr(unsafe.Pointer(unsafe.SliceData(payload))), uintptr(len(payload)), 0,
		uintptr(unsafe.Pointer(unsafe.SliceData(buffer))), uintptr(len(buffer)), uintptr(timeout.Milliseconds()),
	)
	if replies == 0 {
		return nil, fmt.Errorf("send an ICMP echo request: %w", err)
	}
	reply := (*echoReply)(unsafe.Pointer(unsafe.SliceData(buffer)))
	if reply.Status != icmpStatusSuccess {
		return nil, fmt.Errorf("the ICMP echo request failed with status %d", reply.Status)
	}
	if reply.Data == nil || int(reply.DataSize) > len(payload) {
		return nil, nil
	}
	return append([]byte(nil), unsafe.Slice(reply.Data, reply.DataSize)...), nil
}

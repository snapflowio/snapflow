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

package vmm

import (
	"context"
	"errors"
	"fmt"
	"net"
	"unsafe"

	"golang.org/x/sys/windows"
)

const peerProcessQuery = 0x58000100

func socketOwnerPID(ctx context.Context, socketPath, _ string) (_ int, returnErr error) {
	probeCtx, cancel := context.WithTimeout(ctx, socketProbeTimeout)
	defer cancel()
	connection, err := (&net.Dialer{}).DialContext(probeCtx, "unix", socketPath)
	if err != nil {
		return 0, fmt.Errorf("connect to socket %s: %w", socketPath, err)
	}
	defer func() { returnErr = errors.Join(returnErr, connection.Close()) }()
	unixConnection, ok := connection.(*net.UnixConn)
	if !ok {
		return 0, fmt.Errorf("socket %s is not a unix socket", socketPath)
	}
	raw, err := unixConnection.SyscallConn()
	if err != nil {
		return 0, fmt.Errorf("access socket %s: %w", socketPath, err)
	}
	var pid, returned uint32
	var queryErr error
	if err := raw.Control(func(descriptor uintptr) {
		queryErr = windows.WSAIoctl(windows.Handle(descriptor), peerProcessQuery, nil, 0, (*byte)(unsafe.Pointer(&pid)), uint32(unsafe.Sizeof(pid)), &returned, nil, 0)
	}); err != nil {
		return 0, fmt.Errorf("access socket %s: %w", socketPath, err)
	}
	if queryErr != nil {
		return 0, fmt.Errorf("read the owner of socket %s: %w", socketPath, queryErr)
	}
	return int(pid), nil
}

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

package cloudhypervisor

import (
	"context"
	"errors"
	"fmt"
	"net"

	"golang.org/x/sys/unix"

	"github.com/snapflowio/microvm-go/internal/jail"
)

func socketOwnerPID(ctx context.Context, socketPath, instanceID string) (int, error) {
	pid, err := socketPeerPID(ctx, socketPath)
	if err != nil {
		return 0, err
	}
	inScope, err := jail.ProcessInScope(pid, instanceID)
	if err != nil {
		return 0, fmt.Errorf("verify the owner of socket %s: %w", socketPath, err)
	}
	if !inScope {
		return 0, fmt.Errorf("socket %s is owned by process %d outside the scope of instance %s", socketPath, pid, instanceID)
	}
	return pid, nil
}

func socketPeerPID(ctx context.Context, socketPath string) (returnPID int, returnErr error) {
	probeCtx, cancel := context.WithTimeout(ctx, socketProbeTimeout)
	defer cancel()
	connection, err := (&net.Dialer{}).DialContext(probeCtx, "unix", socketPath)
	if err != nil {
		return 0, fmt.Errorf("connect to socket %s: %w", socketPath, err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, connection.Close())
	}()
	unixConnection, ok := connection.(*net.UnixConn)
	if !ok {
		return 0, fmt.Errorf("socket %s is not a unix socket", socketPath)
	}
	raw, err := unixConnection.SyscallConn()
	if err != nil {
		return 0, fmt.Errorf("access socket %s: %w", socketPath, err)
	}
	var credentials *unix.Ucred
	var credentialsErr error
	if err := raw.Control(func(fd uintptr) {
		credentials, credentialsErr = unix.GetsockoptUcred(int(fd), unix.SOL_SOCKET, unix.SO_PEERCRED)
	}); err != nil {
		return 0, fmt.Errorf("access socket %s: %w", socketPath, err)
	}
	if credentialsErr != nil {
		return 0, fmt.Errorf("read the peer credentials of socket %s: %w", socketPath, credentialsErr)
	}
	return int(credentials.Pid), nil
}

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

package gvisor

import (
	"context"
	"errors"
	"fmt"
	"net"
	"path"
	"strconv"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

const descriptorDirectory = "/proc/self/fd"

func dialGuest(ctx context.Context, port uint32) (_ net.Conn, returnErr error) {
	socket := path.Join(portsDirectory, guestconfig.ProvidedPortName(port))
	descriptor, err := unix.Open(socket, unix.O_PATH|unix.O_NOFOLLOW|unix.O_CLOEXEC, 0)
	if err != nil {
		return nil, fmt.Errorf("find guest port %d: %w", port, err)
	}
	defer func() { returnErr = errors.Join(returnErr, unix.Close(descriptor)) }()
	var status unix.Stat_t
	if err := unix.Fstat(descriptor, &status); err != nil {
		return nil, fmt.Errorf("inspect guest port %d: %w", port, err)
	}
	if status.Mode&unix.S_IFMT != unix.S_IFSOCK {
		return nil, fmt.Errorf("guest port %d is not a socket", port)
	}
	address := path.Join(descriptorDirectory, strconv.Itoa(descriptor))
	connection, err := (&net.Dialer{}).DialContext(ctx, unixNetwork, address)
	if err != nil {
		return nil, fmt.Errorf("dial guest port %d: %w", port, err)
	}
	return connection, nil
}

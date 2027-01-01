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
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"path"
	"strconv"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/config"
	"golang.org/x/sys/unix"
)

const (
	guestDialTimeout    = 5 * time.Second
	guestRequestFormat  = "CONNECT %d\n"
	guestAcceptedFormat = "OK %d\n"
	descriptorDirectory = "/proc/self/fd"
)

type guestProxy struct {
	listener net.Listener
	sandbox  *runningSandbox
	logger   *slog.Logger
}

func (p *guestProxy) run(ctx context.Context) {
	for {
		connection, err := p.listener.Accept()
		if err != nil {
			if !errors.Is(err, net.ErrClosed) {
				p.logger.Error("the guest socket stopped", "error", err)
				p.sandbox.requestStop()
			}
			return
		}
		go func() {
			if err := relay(ctx, connection); err != nil {
				p.logger.Debug("a guest connection ended with an error", "error", err)
			}
		}()
	}
}

func relay(ctx context.Context, client net.Conn) (returnErr error) {
	defer func() { returnErr = errors.Join(returnErr, client.Close()) }()
	if err := client.SetReadDeadline(time.Now().Add(guestDialTimeout)); err != nil {
		return fmt.Errorf("set the guest request deadline: %w", err)
	}
	reader := bufio.NewReader(client)
	line, err := reader.ReadString('\n')
	if err != nil {
		return fmt.Errorf("read the guest request: %w", err)
	}
	var port uint32
	if _, err := fmt.Sscanf(line, guestRequestFormat, &port); err != nil {
		return fmt.Errorf("parse the guest request: %w", err)
	}
	if err := client.SetReadDeadline(time.Time{}); err != nil {
		return fmt.Errorf("clear the guest request deadline: %w", err)
	}
	guest, err := dialGuest(ctx, port)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, guest.Close()) }()
	if _, err := fmt.Fprintf(client, guestAcceptedFormat, port); err != nil {
		return fmt.Errorf("accept the guest request: %w", err)
	}
	sent := make(chan error, 1)
	go func() { sent <- forward(guest, reader) }()
	received := forward(client, guest)
	return errors.Join(received, <-sent)
}

func forward(destination net.Conn, source io.Reader) error {
	_, copyErr := io.Copy(destination, source)
	closer, ok := destination.(interface{ CloseWrite() error })
	if !ok {
		return errors.Join(copyErr, destination.Close())
	}
	return errors.Join(copyErr, closer.CloseWrite())
}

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
	connection, err := (&net.Dialer{Timeout: guestDialTimeout}).DialContext(ctx, unixNetwork, address)
	if err != nil {
		return nil, fmt.Errorf("dial guest port %d: %w", port, err)
	}
	return connection, nil
}

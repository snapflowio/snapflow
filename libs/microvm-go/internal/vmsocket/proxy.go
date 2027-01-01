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

package vmsocket

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"time"

	"github.com/snapflowio/tunnel-go/streamio"
)

type GuestDialer func(ctx context.Context, port uint32) (net.Conn, error)

type proxyClient struct {
	bufferedConn
}

func (client *proxyClient) CloseWrite() error { return streamio.CloseWrite(client.Conn) }

func ServeProxy(ctx context.Context, listener net.Listener, dial GuestDialer, logger *slog.Logger) error {
	for {
		connection, err := listener.Accept()
		if errors.Is(err, net.ErrClosed) {
			return nil
		}
		if err != nil {
			return fmt.Errorf("accept a guest connection: %w", err)
		}
		go func() {
			if err := relay(ctx, connection, dial); err != nil {
				logger.Debug("a guest connection ended with an error", "error", err)
			}
		}()
	}
}

func relay(ctx context.Context, connection net.Conn, dial GuestDialer) (returnErr error) {
	defer func() { returnErr = errors.Join(returnErr, closeProxied(connection)) }()
	client := &proxyClient{bufferedConn{Conn: connection, reader: bufio.NewReader(connection)}}
	port, err := client.requestedPort()
	if err != nil {
		return err
	}
	dialContext, cancel := context.WithTimeout(ctx, handshakeTimeout)
	defer cancel()
	guest, err := dial(dialContext, port)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, closeProxied(guest)) }()
	if _, err := fmt.Fprintf(client, handshakeAcceptedFormat, port); err != nil {
		return fmt.Errorf("accept the guest request: %w", err)
	}
	return streamio.ProxyBidirectional(client, guest)
}

func (client *proxyClient) requestedPort() (uint32, error) {
	if err := client.SetReadDeadline(time.Now().Add(handshakeTimeout)); err != nil {
		return 0, fmt.Errorf("set the guest request deadline: %w", err)
	}
	line, err := client.reader.ReadString('\n')
	if err != nil {
		return 0, fmt.Errorf("read the guest request: %w", err)
	}
	var port uint32
	if _, err := fmt.Sscanf(line, handshakeRequestFormat, &port); err != nil {
		return 0, fmt.Errorf("parse the guest request: %w", err)
	}
	if err := client.SetReadDeadline(time.Time{}); err != nil {
		return 0, fmt.Errorf("clear the guest request deadline: %w", err)
	}
	return port, nil
}

func closeProxied(connection net.Conn) error {
	if err := connection.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		return fmt.Errorf("close a proxied connection: %w", err)
	}
	return nil
}

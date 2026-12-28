// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package httpproxy

import (
	"net"
	"sync"
	"time"

	"github.com/snapflowio/tunnel-go/streamio"
	"github.com/snapflowio/tunnel-go/transport"
)

const (
	unknownNetwork       = "unknown"
	edgeEndpointLabel    = "edge"
	machineEndpointLabel = "machine"
)

type stringAddress string

func (address stringAddress) Network() string {
	return unknownNetwork
}

func (address stringAddress) String() string {
	return string(address)
}

type tunnelStreamConnection struct {
	transport.Stream
	closeOnce sync.Once
	closeErr  error
}

func (connection *tunnelStreamConnection) Close() error {
	connection.closeOnce.Do(func() {
		connection.closeErr = connection.Stream.Close()
	})
	return connection.closeErr
}

func (connection *tunnelStreamConnection) LocalAddr() net.Addr {
	return stringAddress(edgeEndpointLabel)
}

func (connection *tunnelStreamConnection) RemoteAddr() net.Addr {
	return stringAddress(machineEndpointLabel)
}

type writeTimeoutConnection struct {
	net.Conn
	timeout time.Duration
}

func (connection *writeTimeoutConnection) Write(payload []byte) (int, error) {
	return withProgressDeadline(connection.SetWriteDeadline, connection.timeout, func() (int, error) {
		return connection.Conn.Write(payload)
	})
}

func (connection *writeTimeoutConnection) CloseWrite() error {
	return streamio.CloseWrite(connection.Conn)
}

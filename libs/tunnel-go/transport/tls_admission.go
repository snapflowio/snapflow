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

package transport

import (
	"crypto/tls"
	"errors"
	"log/slog"
	"net"
	"sync"
)

type tlsAdmissionListener struct {
	net.Listener
	tlsConfig    *tls.Config
	handshakes   *handshakeLimiter
	reservations sync.Map
}

func (listener *tlsAdmissionListener) Accept() (net.Conn, error) {
	for {
		connection, err := listener.Listener.Accept()
		if err != nil {
			return nil, err
		}
		slot, err := listener.handshakes.reserve(connection.RemoteAddr().String())
		if err != nil {
			closeRejectedConnection(connection, err)
			continue
		}
		secured := tls.Server(connection, listener.tlsConfig)
		listener.reservations.Store(secured, slot)
		return secured, nil
	}
}

func (listener *tlsAdmissionListener) release(connection net.Conn) {
	value, held := listener.reservations.LoadAndDelete(connection)
	if !held {
		return
	}
	if slot, valid := value.(*handshakeSlot); valid {
		slot.release()
	}
}

func closeRejectedConnection(connection net.Conn, reason error) {
	if err := connection.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		slog.Debug(
			"rejected fallback TLS connection did not close cleanly",
			"reason",
			reason,
			"error",
			err,
		)
	}
}

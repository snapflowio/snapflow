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

package streamio

import (
	"io"
	"time"
)

type DeadlineReadWriteCloser interface {
	io.ReadWriteCloser
	SetDeadline(time.Time) error
}

type idleTimeoutConnection struct {
	connection DeadlineReadWriteCloser
	timeout    time.Duration
}

func IdleTimeout(connection DeadlineReadWriteCloser, timeout time.Duration) io.ReadWriteCloser {
	return &idleTimeoutConnection{connection: connection, timeout: timeout}
}

func (connection *idleTimeoutConnection) Read(destination []byte) (int, error) {
	if err := connection.connection.SetDeadline(time.Now().Add(connection.timeout)); err != nil {
		return 0, err
	}
	return connection.connection.Read(destination)
}

func (connection *idleTimeoutConnection) Write(payload []byte) (int, error) {
	if err := connection.connection.SetDeadline(time.Now().Add(connection.timeout)); err != nil {
		return 0, err
	}
	return connection.connection.Write(payload)
}

func (connection *idleTimeoutConnection) Close() error {
	return connection.connection.Close()
}

func (connection *idleTimeoutConnection) CloseWrite() error {
	return CloseWrite(connection.connection)
}

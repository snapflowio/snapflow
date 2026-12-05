// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package jail

import (
	"context"
	"fmt"
	"sync"

	systemd "github.com/coreos/go-systemd/v22/dbus"
)

type systemdBus struct {
	mu         sync.Mutex
	connection *systemd.Conn
}

var bus systemdBus //nolint:gochecknoglobals // one system bus connection serves every scope operation in the process

func withSystemd(ctx context.Context, operation func(*systemd.Conn) error) error {
	connection, err := bus.connect(ctx)
	if err != nil {
		return err
	}
	err = operation(connection)
	if err != nil && !connection.Connected() {
		bus.forget(connection)
	}
	return err
}

func (b *systemdBus) connect(ctx context.Context) (*systemd.Conn, error) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.connection != nil && b.connection.Connected() {
		return b.connection, nil
	}
	if b.connection != nil {
		b.connection.Close()
	}
	connection, err := systemd.NewSystemConnectionContext(context.WithoutCancel(ctx))
	if err != nil {
		b.connection = nil
		return nil, fmt.Errorf("connect to systemd: %w", err)
	}
	b.connection = connection
	return connection, nil
}

func (b *systemdBus) forget(connection *systemd.Conn) {
	b.mu.Lock()
	defer b.mu.Unlock()
	if b.connection != connection {
		return
	}
	connection.Close()
	b.connection = nil
}

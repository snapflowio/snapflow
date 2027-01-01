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

package hcsvmm

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/net"
	"github.com/snapflowio/microvm-go/internal/network/usernet"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
)

const (
	linkRetryDelay  = 100 * time.Millisecond
	linkDialTimeout = 5 * time.Second
)

func (link networkLink) run(ctx context.Context, machine *hcs.Machine, logger *slog.Logger) {
	for {
		if err := link.connect(ctx, machine); err != nil && ctx.Err() == nil {
			logger.Debug("the sandbox network link is down; reconnecting", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(linkRetryDelay):
		}
	}
}

func (link networkLink) connect(ctx context.Context, machine *hcs.Machine) error {
	dialCtx, cancel := context.WithTimeout(ctx, linkDialTimeout)
	defer cancel()
	guest, err := machine.Dial(dialCtx, guestnet.Port)
	if err != nil {
		return fmt.Errorf("dial the guest network device: %w", err)
	}
	network, err := usernet.AttachLink(dialCtx, link.Streams, link.Name)
	if err != nil {
		return errors.Join(err, guest.Close())
	}
	return join(ctx, guest, network)
}

func join(ctx context.Context, guest, network net.Conn) error {
	closed := make(chan error, 1)
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	context.AfterFunc(ctx, func() { closed <- errors.Join(closeConnection(guest), closeConnection(network)) })
	received := make(chan error, 1)
	go func() {
		defer cancel()
		_, err := io.Copy(guest, network)
		received <- err
	}()
	_, sent := io.Copy(network, guest)
	cancel()
	return errors.Join(sent, <-received, <-closed)
}

func closeConnection(connection net.Conn) error {
	if err := connection.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		return err
	}
	return nil
}

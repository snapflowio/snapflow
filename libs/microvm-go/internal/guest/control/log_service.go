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

package guestcontrol

import (
	"context"
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

const unixNetwork = "unix"

func StartLogService(ctx context.Context, reader LogReader, socketPath string) (*Service, error) {
	if reader == nil {
		return nil, errors.New("guest log reader is required")
	}
	if err := os.MkdirAll(filepath.Dir(socketPath), fileio.SharedDirectory); err != nil {
		return nil, fmt.Errorf("create guest log socket directory: %w", err)
	}
	if err := os.Remove(socketPath); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("remove stale guest log socket: %w", err)
	}
	listener, err := (&net.ListenConfig{}).Listen(ctx, unixNetwork, socketPath)
	if err != nil {
		return nil, fmt.Errorf("listen on guest log socket %s: %w", socketPath, err)
	}
	if err := os.Chmod(socketPath, fileio.PrivateFile); err != nil {
		return nil, errors.Join(fmt.Errorf("restrict guest log socket: %w", err), listener.Close())
	}
	handler := echo.New()
	handler.GET(guest.ProtocolPath(protocol.LogsStreamRoute), logHandler{reader: reader}.serve)
	return serve(handler, listener), nil
}

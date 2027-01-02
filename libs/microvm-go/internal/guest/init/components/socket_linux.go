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

package components

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"time"

	"golang.org/x/sys/unix"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/vmsocket"
)

const (
	componentSocketDialTimeout  = 2 * time.Second
	componentSocketPollInterval = 2 * time.Millisecond
)

func waitComponentSocket(ctx context.Context, socketPath string) error {
	dial := vmsocket.DialUnixTimeout(socketPath, componentSocketDialTimeout)
	retry := time.NewTicker(componentSocketPollInterval)
	defer retry.Stop()
	for {
		if err := fileio.WaitExists(ctx, socketPath); err != nil {
			return err
		}
		connection, err := dial(ctx, "unix", socketPath)
		if err == nil {
			return connection.Close()
		}
		if !errors.Is(err, unix.ECONNREFUSED) && !errors.Is(err, unix.EAGAIN) && !errors.Is(err, fs.ErrNotExist) {
			return err
		}
		select {
		case <-ctx.Done():
			return fmt.Errorf("wait for %s to accept connections: %w", socketPath, errors.Join(context.Cause(ctx), err))
		case <-retry.C:
		}
	}
}

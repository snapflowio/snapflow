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

package vm

import (
	"context"

	"github.com/snapflowio/microvm-go/internal/vm/guestmemory"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

func (v *VM) Snapshot(ctx context.Context, path string) error {
	return v.launcher.backend.Monitor(v.spec.SocketPath).Snapshot(ctx, path)
}

func (v *VM) RestoreSnapshotWriteLimits(context.Context) error { return nil }

func (l *Launcher) Restore(ctx context.Context, config vmm.Config, snapshotPath string) (Restored, error) {
	process, err := l.backend.Restore(ctx, config, snapshotPath)
	return Restored{Process: process, Memory: guestmemory.Unknown}, err
}

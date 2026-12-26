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

package vm

import (
	"context"
	"fmt"

	"github.com/snapflowio/microvm-go/internal/vmm"
)

func (v *VM) Pause(ctx context.Context) error {
	return v.launcher.backend.Monitor(v.spec.SocketPath).Pause(ctx)
}

func (v *VM) Resume(ctx context.Context) error {
	return v.launcher.backend.Monitor(v.spec.SocketPath).Resume(ctx)
}

func (v *VM) Paused(ctx context.Context) (bool, error) {
	info, err := v.launcher.backend.Monitor(v.spec.SocketPath).Info(ctx)
	if err != nil {
		return false, err
	}
	switch info.State {
	case vmm.VMStatePaused:
		return true, nil
	case vmm.VMStateRunning:
		return false, nil
	default:
		return false, fmt.Errorf("unexpected VM state %q", info.State)
	}
}

func (v *VM) ResumeIfPaused(ctx context.Context) (bool, error) {
	paused, err := v.Paused(ctx)
	if err != nil {
		return false, fmt.Errorf("inspect the VM state: %w", err)
	}
	if !paused {
		return false, nil
	}
	if err := v.Resume(ctx); err != nil {
		return false, fmt.Errorf("resume the paused VM: %w", err)
	}
	return true, nil
}

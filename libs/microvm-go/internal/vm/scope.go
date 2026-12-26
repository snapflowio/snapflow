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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

func (l *Launcher) Features() microvm.Features {
	return l.backend.Features()
}

func (l *Launcher) LimitTotalMemory(ctx context.Context, bytes uint64) error {
	return l.backend.Scope().LimitTotalMemory(ctx, bytes)
}

func (v *VM) InScope(ctx context.Context, process vmm.Process) (bool, error) {
	return v.launcher.backend.Scope().Contains(ctx, v.scopeTarget(process))
}

func (v *VM) CPUUsageMicros(ctx context.Context, process vmm.Process) (uint64, error) {
	return v.launcher.backend.Scope().CPUUsageMicros(ctx, v.scopeTarget(process))
}

func (v *VM) WrittenBytes(ctx context.Context, process vmm.Process) (int64, error) {
	return v.launcher.backend.Scope().WrittenBytes(ctx, v.scopeTarget(process))
}

func (v *VM) scopeTarget(process vmm.Process) vmm.ScopeTarget {
	return vmm.ScopeTarget{ID: v.spec.ID, Process: process, SocketPath: v.spec.SocketPath}
}

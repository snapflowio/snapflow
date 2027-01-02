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

package jailed

import (
	"context"
	"fmt"

	"github.com/snapflowio/microvm-go/internal/jail/scopes"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

type Scope struct {
	WritesOutsideProcess bool
}

var _ vmm.ResourceScope = Scope{}

func (Scope) Contains(_ context.Context, target vmm.ScopeTarget) (bool, error) {
	running, err := scopes.ProcessInScope(target.Process.PID, target.ID)
	if err != nil {
		return false, fmt.Errorf("check the resource scope of microVM %s: %w", target.ID, err)
	}
	return running, nil
}

func (Scope) CPUUsageMicros(_ context.Context, target vmm.ScopeTarget) (uint64, error) {
	usage, err := scopes.CPUUsageMicros(target.Process.PID)
	if err != nil {
		return 0, fmt.Errorf("read the CPU usage of microVM %s: %w", target.ID, err)
	}
	return usage, nil
}

func (scope Scope) WrittenBytes(_ context.Context, target vmm.ScopeTarget) (int64, error) {
	count := scopes.WrittenBytes
	if scope.WritesOutsideProcess {
		count = scopes.ScopeWrittenBytes
	}
	written, err := count(target.Process.PID)
	if err != nil {
		return 0, fmt.Errorf("read the disk writes of microVM %s: %w", target.ID, err)
	}
	return written, nil
}

func (Scope) LimitTotalMemory(ctx context.Context, bytes uint64) error {
	if err := scopes.LimitSliceMemory(ctx, bytes); err != nil {
		return fmt.Errorf("limit the memory of all microVMs: %w", err)
	}
	return nil
}

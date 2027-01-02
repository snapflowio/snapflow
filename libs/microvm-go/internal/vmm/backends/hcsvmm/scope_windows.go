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
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/jail/scopes"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	operationMeasureWrites = "measure microVM disk writes"
	operationLimitMemory   = "limit microVM memory"
)

type resourceScope struct{}

var _ vmm.ResourceScope = resourceScope{}

func (resourceScope) Contains(_ context.Context, target vmm.ScopeTarget) (bool, error) {
	running, err := scopes.ProcessInScope(target.Process.PID, target.ID)
	if err != nil {
		return false, fmt.Errorf("check the resource scope of microVM %s: %w", target.ID, err)
	}
	return running, nil
}

func (resourceScope) CPUUsageMicros(ctx context.Context, target vmm.ScopeTarget) (uint64, error) {
	usage, err := newMonitor(target.SocketPath).cpuUsageMicros(ctx)
	if err != nil {
		return 0, fmt.Errorf("read the CPU usage of microVM %s: %w", target.ID, err)
	}
	return usage, nil
}

func (resourceScope) WrittenBytes(context.Context, vmm.ScopeTarget) (int64, error) {
	return 0, microvm.Errorf(microvm.CodeUnsupported, operationMeasureWrites, "the Host Compute Service does not report the disk writes of a microVM")
}

func (resourceScope) LimitTotalMemory(context.Context, uint64) error {
	return microvm.Errorf(microvm.CodeUnsupported, operationLimitMemory, "the Host Compute Service has no shared memory limit for microVMs")
}

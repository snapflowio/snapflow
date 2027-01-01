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

package instances

import (
	"context"
	"fmt"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const operationVerifyConfinement = "verify instance confinement"

func (m *Manager) VerifyConfinement(ctx context.Context, instanceID string) error {
	guard, err := m.lifecycle.ReadLock(ctx, instanceID)
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		return err
	}
	instance := m.launcher.VM(vmSpec(metadata))
	if metadata.State != microvm.StateStarted || !instance.Running(ctx) {
		return microvm.Errorf(microvm.CodeInvalidState, operationVerifyConfinement, "instance %s is not running", instanceID)
	}
	return instance.VerifyConfinement(ctx)
}

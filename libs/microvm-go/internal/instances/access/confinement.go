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

package access

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instances/records"
)

const (
	operationVerifyConfinement = "verify instance confinement"
	confinementLockWait        = 10 * time.Second
)

func (a *Access) VerifyConfinement(ctx context.Context, instanceID string) error {
	lockCtx, cancel := context.WithTimeout(ctx, confinementLockWait)
	defer cancel()
	guard, err := a.lifecycle.ReadLock(lockCtx, instanceID)
	if err != nil && ctx.Err() == nil && lockCtx.Err() != nil {
		return microvm.Errorf(microvm.CodeInvalidState, operationVerifyConfinement, "instance %s is busy: %w", instanceID, err)
	}
	if err != nil {
		return fmt.Errorf("acquire instance lifecycle lock: %w", err)
	}
	defer guard.Release()
	metadata, err := a.read(instanceID, operationReadInstance)
	if err != nil {
		return err
	}
	instance := a.launcher.VM(records.VMSpec(metadata))
	if metadata.State != microvm.StateStarted || !instance.Running(ctx) {
		return microvm.Errorf(microvm.CodeInvalidState, operationVerifyConfinement, "instance %s is not running", instanceID)
	}
	err = instance.VerifyConfinement(ctx)
	if err == nil || errors.Is(err, microvm.ErrConfinementViolated) || instance.Running(ctx) {
		return err
	}
	return microvm.Errorf(microvm.CodeInvalidState, operationVerifyConfinement, "instance %s exited during the check: %w", instanceID, err)
}

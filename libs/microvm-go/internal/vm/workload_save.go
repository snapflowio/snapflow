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
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
)

const workloadSavePrepareFailure = "prepare the workload for a save"

func (v *VM) workloadSave() *guest.WorkloadSave {
	if v.spec.Request.Workload == nil {
		return nil
	}
	return v.spec.Request.Workload.Save
}

func (v *VM) PrepareWorkloadSave(ctx context.Context, operation string) error {
	save := v.workloadSave()
	if save == nil {
		return nil
	}
	err := v.saveWorkload(ctx, save, guest.SavePhasePrepare)
	if err == nil {
		return nil
	}
	v.ResumeWorkloadSave(context.WithoutCancel(ctx))
	return microvm.WithCause(microvm.CodeWorkloadSaveFailed, operation, workloadSavePrepareFailure, err)
}

func (v *VM) ResumeWorkloadSave(ctx context.Context) {
	save := v.workloadSave()
	if save == nil {
		return
	}
	if err := v.saveWorkload(ctx, save, guest.SavePhaseResume); err != nil {
		v.launcher.logger.WarnContext(ctx, "could not resume the workload after a save", "instance_id", v.spec.ID, "error", err)
	}
}

func (v *VM) WithWorkloadSaved(ctx context.Context, operation string, run func() error) error {
	if err := v.PrepareWorkloadSave(ctx, operation); err != nil {
		return err
	}
	defer v.ResumeWorkloadSave(context.WithoutCancel(ctx))
	return run()
}

func (v *VM) saveWorkload(ctx context.Context, save *guest.WorkloadSave, phase guest.SavePhase) error {
	client, err := v.workloadClient()
	if err != nil {
		return err
	}
	defer client.Close()
	timeout := time.Duration(save.TimeoutSeconds)*time.Second + guest.WorkloadDrainResponseMargin
	saveCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	return client.SaveWorkload(saveCtx, phase)
}

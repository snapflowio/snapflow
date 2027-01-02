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
	"github.com/snapflowio/microvm-go/internal/guest/control/controlclient"
	"github.com/snapflowio/microvm-go/internal/instances/records"
	"github.com/snapflowio/microvm-go/internal/instances/rollback"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	vmmLaunchPhase       = "vmm_launch_ms"
	guestReadyPhase      = "guest_ready_ms"
	guestServicesPhase   = "guest_services_ms"
	secretInjectionPhase = "secret_injection_ms"
	workloadReadyPhase   = "workload_ready_ms"
)

func (m *Manager) bootInstance(
	ctx context.Context,
	transaction *rollback.Transaction,
	metadata *instancestore.Record,
	assets vm.Assets,
	secretEnv map[string]string,
	timer *vm.PhaseTimer,
) error {
	var process vmm.Process
	if err := m.clearBootConsole(metadata); err != nil {
		return err
	}
	if err := timer.Time(vmmLaunchPhase, func() error {
		var startErr error
		process, startErr = m.launcher.Start(ctx, records.VMSpec(*metadata), assets)
		return startErr
	}); err != nil {
		return err
	}
	if err := transaction.Defer("instance VMM process", func(rollbackCtx context.Context) error {
		return m.launcher.Terminate(rollbackCtx, process)
	}); err != nil {
		return err
	}
	guestClient, err := controlclient.NewClient(metadata.VsockSocket, metadata.ControlAuthToken)
	if err != nil {
		return fmt.Errorf("create guest lifecycle client: %w", err)
	}
	defer guestClient.Close()
	boot := guestBoot{instance: m.launcher.VM(records.VMSpec(*metadata)), process: process}
	if err := timer.Time(guestReadyPhase, func() error {
		return boot.instance.WaitForGuestWith(ctx, process, guestClient)
	}); err != nil {
		return m.failBoot(ctx, metadata, boot, err, explainedExit)
	}
	if err := timer.Time(guestServicesPhase, func() error {
		return boot.instance.WaitForServices(ctx, process, guestClient)
	}); err != nil {
		return m.failBoot(ctx, metadata, boot, err, explainedExit)
	}
	if err := timer.Time(secretInjectionPhase, func() error {
		return boot.instance.InjectSecrets(ctx, process, secretEnv, guestClient)
	}); err != nil {
		return m.failBoot(ctx, metadata, boot, err, explainedExit)
	}
	if err := timer.Time(workloadReadyPhase, func() error {
		return boot.instance.WaitForWorkload(ctx, process, guestClient)
	}); err != nil {
		return m.failBoot(ctx, metadata, boot, err, workloadStartFailure)
	}
	return m.commitStarted(ctx, metadata, process)
}

func explainedExit(ctx context.Context, boot guestBoot, cause error) error {
	return boot.instance.ExplainExit(ctx, boot.process, cause)
}

func workloadStartFailure(ctx context.Context, boot guestBoot, cause error) error {
	return microvm.WithCause(
		microvm.CodeWorkloadStartFailed,
		operationBoot,
		"the workload did not become ready",
		boot.instance.ExplainExit(ctx, boot.process, cause),
	)
}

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

package guestinit

import (
	"context"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go/internal/guestconfig"
)

func runConfiguredWorkload(
	ctx context.Context,
	cfg *guestconfig.Boot,
	workloadEnv []string,
	supervisor *workloadSupervisor,
	bootStarted time.Time,
	phaseStarted time.Time,
	acknowledge func() error,
) (workloadOutcome, error) {
	config, err := workloadConfiguration(cfg, workloadEnv)
	if err != nil {
		logBootMilestone(bootStarted, phaseStarted, bootPhaseWorkload, err)
		return workloadOutcome{}, err
	}
	acknowledged := false
	outcome, err := supervisor.supervise(ctx, config, func() error {
		acknowledged = true
		ackErr := acknowledge()
		logBootMilestone(bootStarted, phaseStarted, bootPhaseWorkload, ackErr)
		return ackErr
	})
	if err != nil && !acknowledged {
		logBootMilestone(bootStarted, phaseStarted, bootPhaseWorkload, err)
	}
	return outcome, err
}

func workloadConfiguration(cfg *guestconfig.Boot, workloadEnv []string) (workloadConfig, error) {
	config := workloadConfig{
		args:         commandArgs(cfg),
		dir:          cfg.Workdir,
		spec:         cfg.Workload,
		stopSignal:   cfg.StopSignal,
		generationID: cfg.GuestInit.GenerationID,
	}
	if len(config.args) == 0 {
		return config, nil
	}
	identity, err := resolveWorkloadIdentity(cfg.OSUser)
	if err != nil {
		return workloadConfig{}, fmt.Errorf("resolve workload user: %w", err)
	}
	config.identity = identity
	config.env = environmentWithDefaultHome(workloadEnv, identity.home)
	return config, nil
}

func (outcome workloadOutcome) exitCode() int {
	if outcome.exit == nil {
		return 0
	}
	return outcome.exit.Code
}

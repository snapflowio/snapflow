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

package report

import (
	"log/slog"
	"os"
	"time"

	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
)

type bootPhase string

const (
	BootPhaseEssentialMounts bootPhase = "essential_mounts"
	BootPhaseRootFilesystem  bootPhase = "root_filesystem"
	BootPhaseConfiguration   bootPhase = "configuration"
	BootPhaseNetwork         bootPhase = "network"
	BootPhaseBundles         bootPhase = "platform_bundles"
	BootPhaseGPU             bootPhase = "gpu"
	BootPhaseCgroups         bootPhase = "cgroups"
	BootPhaseVolumes         bootPhase = "volumes"
	BootPhaseContainers      bootPhase = "containers"
	BootPhaseControl         bootPhase = "control_listener"
	BootPhaseComponents      bootPhase = "platform_components"
	BootPhaseRelays          bootPhase = "service_relays"
	BootPhaseComponentInput  bootPhase = "component_workload"
	BootPhaseWorkload        bootPhase = "workload"
	BootPhaseImageExport     bootPhase = "image_export"
	BootPhaseMaintenance     bootPhase = "filesystem_maintenance"
)

func LogBootMilestone(bootStarted, phaseStarted time.Time, phase bootPhase, err error) {
	outcome := "ok"
	if err != nil {
		outcome = "error"
	}
	logging.Log(
		"boot milestone phase=%s outcome=%s phase_ms=%d total_ms=%d",
		phase,
		outcome,
		time.Since(phaseStarted).Milliseconds(),
		time.Since(bootStarted).Milliseconds(),
	)
}

func RunBootPhase(bootStarted time.Time, phase bootPhase, operation func() error) error {
	phaseStarted := time.Now()
	err := operation()
	LogBootMilestone(bootStarted, phaseStarted, phase, err)
	return err
}

func NewControlLogger() *slog.Logger {
	return slog.New(slog.NewTextHandler(os.Stderr, nil))
}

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

package guest

import (
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
)

const (
	MaximumWorkloadCommandArguments      = 64
	MaximumWorkloadCommandArgumentLength = 4096
	MaximumWorkloadSaveSteps             = 8
	MaximumWorkloadLogPatternLength      = 512
	MaximumWorkloadProbePathLength       = 1024
	MaximumWorkloadRestartExitCodes      = 32
	MinimumWorkloadExpectedStatus        = 200
	MaximumWorkloadExpectedStatus        = 399
	MaximumWorkloadExitCode              = 255
	minimumWorkloadPort                  = 1
	maximumWorkloadPort                  = 65535
	minimumWorkloadSeconds               = 1
	workloadPathPrefix                   = "/"
)

func (spec *WorkloadSpec) validateHooks() error {
	if spec.RestartPolicy != nil {
		if err := spec.RestartPolicy.validate(); err != nil {
			return err
		}
	}
	if spec.PostStart != nil {
		if err := spec.PostStart.validate("postStart"); err != nil {
			return err
		}
	}
	if spec.PreStop != nil {
		if err := spec.PreStop.validate("preStop"); err != nil {
			return err
		}
	}
	if spec.Save != nil {
		if err := spec.Save.validate(); err != nil {
			return err
		}
	}
	if spec.Readiness != nil {
		return spec.Readiness.validate()
	}
	return nil
}

func (policy RestartPolicy) validate() error {
	if len(policy.ExitCodes) == 0 {
		return nil
	}
	if policy.Kind != RestartOnFailure {
		return fmt.Errorf("workload restart policy %q does not accept exit codes", policy.Kind)
	}
	if len(policy.ExitCodes) > MaximumWorkloadRestartExitCodes {
		return fmt.Errorf("workload restart policy lists more than %d exit codes", MaximumWorkloadRestartExitCodes)
	}
	for _, code := range policy.ExitCodes {
		if code < 1 || code > MaximumWorkloadExitCode {
			return fmt.Errorf("workload restart exit code %d is outside 1-%d", code, MaximumWorkloadExitCode)
		}
	}
	return nil
}

func (hook WorkloadHook) validate(name string) error {
	if !slices.Contains([]WorkloadActionKind{WorkloadActionExec, WorkloadActionHTTP}, hook.Action.Kind) {
		return fmt.Errorf("workload %s hook action %q must be exec or http", name, hook.Action.Kind)
	}
	if err := validateSeconds(name+" hook timeout", hook.TimeoutSeconds, MaximumWorkloadHookTimeout); err != nil {
		return err
	}
	return hook.Action.validate()
}

func (save WorkloadSave) validate() error {
	if len(save.Prepare) == 0 || len(save.Prepare) > MaximumWorkloadSaveSteps || len(save.Resume) > MaximumWorkloadSaveSteps {
		return fmt.Errorf("workload save hook needs 1-%d prepare steps and at most %d resume steps", MaximumWorkloadSaveSteps, MaximumWorkloadSaveSteps)
	}
	for _, step := range slices.Concat(save.Prepare, save.Resume) {
		if step.Kind != WorkloadActionExec {
			return fmt.Errorf("workload save step %q must be exec", step.Kind)
		}
		if err := step.validate(); err != nil {
			return err
		}
	}
	return validateSeconds("save hook timeout", save.TimeoutSeconds, MaximumWorkloadSaveTimeout)
}

func (readiness WorkloadReadiness) validate() error {
	if err := validateSeconds("readiness start grace", readiness.StartGraceSeconds, MaximumWorkloadStartGrace); err != nil {
		return err
	}
	if err := validateSeconds("readiness interval", readiness.IntervalSeconds, MaximumWorkloadProbeInterval); err != nil {
		return err
	}
	return readiness.Probe.validate()
}

func (action WorkloadAction) validate() error {
	switch action.Kind {
	case WorkloadActionExec:
		return validateCommand(action.Command)
	case WorkloadActionHTTP:
		if err := validatePort(action.Port); err != nil {
			return err
		}
		if !strings.HasPrefix(action.Path, workloadPathPrefix) || len(action.Path) > MaximumWorkloadProbePathLength {
			return fmt.Errorf("workload http path must start with / and stay within %d bytes", MaximumWorkloadProbePathLength)
		}
		if action.ExpectStatus < MinimumWorkloadExpectedStatus || action.ExpectStatus > MaximumWorkloadExpectedStatus {
			return fmt.Errorf("workload http expected status %d is outside %d-%d", action.ExpectStatus, MinimumWorkloadExpectedStatus, MaximumWorkloadExpectedStatus)
		}
		return nil
	case WorkloadActionTCP:
		return validatePort(action.Port)
	case WorkloadActionLog:
		if action.Pattern == "" || len(action.Pattern) > MaximumWorkloadLogPatternLength {
			return fmt.Errorf("workload log pattern must have 1-%d bytes", MaximumWorkloadLogPatternLength)
		}
		if _, err := regexp.Compile(action.Pattern); err != nil {
			return fmt.Errorf("compile workload log pattern: %w", err)
		}
		return nil
	default:
		return fmt.Errorf("unsupported workload action %q", action.Kind)
	}
}

func validateCommand(command []string) error {
	if len(command) == 0 || len(command) > MaximumWorkloadCommandArguments {
		return fmt.Errorf("workload exec command needs 1-%d arguments", MaximumWorkloadCommandArguments)
	}
	for _, argument := range command {
		if argument == "" || len(argument) > MaximumWorkloadCommandArgumentLength {
			return fmt.Errorf("workload exec argument must have 1-%d bytes", MaximumWorkloadCommandArgumentLength)
		}
	}
	return nil
}

func validatePort(port int) error {
	if port < minimumWorkloadPort || port > maximumWorkloadPort {
		return fmt.Errorf("workload port %d is outside %d-%d", port, minimumWorkloadPort, maximumWorkloadPort)
	}
	return nil
}

func validateSeconds(name string, seconds int, maximum time.Duration) error {
	if seconds < minimumWorkloadSeconds || time.Duration(seconds)*time.Second > maximum {
		return fmt.Errorf("workload %s %d s is outside %d-%d s", name, seconds, minimumWorkloadSeconds, int(maximum.Seconds()))
	}
	return nil
}

func ValidateWorkloadStopSignal(signal string) error {
	if signal != "" && !slices.Contains(WorkloadStopSignals(), signal) {
		return fmt.Errorf("unsupported workload stop signal %q", signal)
	}
	return nil
}

func (request WorkloadStopRequest) Validate() error {
	if request.GraceSeconds < 0 || time.Duration(request.GraceSeconds)*time.Second > MaximumWorkloadStopGrace {
		return fmt.Errorf("workload stop grace %d s is outside 0-%d s", request.GraceSeconds, int(MaximumWorkloadStopGrace.Seconds()))
	}
	return ValidateWorkloadStopSignal(request.Signal)
}

func (request WorkloadSaveRequest) Validate() error {
	if request.Phase != SavePhasePrepare && request.Phase != SavePhaseResume {
		return fmt.Errorf("unsupported workload save phase %q", request.Phase)
	}
	return nil
}

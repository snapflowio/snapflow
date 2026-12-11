/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

package guest

import (
	"fmt"
	"slices"
	"time"
)

const (
	DefaultWorkloadStopGrace     = 30 * time.Second
	MaximumWorkloadStopGrace     = 300 * time.Second
	WorkloadDrainResponseMargin  = 5 * time.Second
	WorkloadForceKillTimeout     = 2 * time.Second
	WorkloadRestartInitialDelay  = time.Second
	WorkloadRestartMaximumDelay  = 5 * time.Minute
	WorkloadRestartStableAfter   = 10 * time.Minute
	WorkloadRestartMaximumTries  = 5
	DefaultWorkloadStopSignal    = "SIGTERM"
	WorkloadReadyReceiptPath     = "/run/microvm-go/workload-ready"
	WorkloadCgroupPath           = "/sys/fs/cgroup/workload"
	UserSessionCgroupPath        = "/sys/fs/cgroup/user"
	WorkloadHookLogPrefix        = "[snapflow-hook]"
	WorkloadLifecycleFeatureV1   = "lifecycle-v1"
	MaximumWorkloadHookTimeout   = 120 * time.Second
	MaximumWorkloadSaveTimeout   = 120 * time.Second
	MaximumWorkloadStartGrace    = 1800 * time.Second
	MaximumWorkloadProbeInterval = 300 * time.Second
)

func WorkloadStopSignals() []string {
	return []string{"SIGTERM", "SIGINT", "SIGQUIT", "SIGHUP", "SIGUSR1", "SIGUSR2", "SIGWINCH"}
}

type TerminationReason string

const (
	TerminationCompleted        TerminationReason = "completed"
	TerminationFailed           TerminationReason = "failed"
	TerminationGracefulStopped  TerminationReason = "graceful-stopped"
	TerminationKilledAfterGrace TerminationReason = "killed-after-grace"
	TerminationOOMKilled        TerminationReason = "oom-killed"
	TerminationForceStopped     TerminationReason = "force-stopped"
	TerminationCrashed          TerminationReason = "crashed"
)

type Termination struct {
	Reason              TerminationReason `json:"reason"`
	ExitCode            *int              `json:"exitCode,omitempty"`
	Signal              string            `json:"signal,omitempty"`
	Message             string            `json:"message"`
	At                  time.Time         `json:"at"`
	Restarts            int               `json:"restarts"`
	RestartLimitReached bool              `json:"restartLimitReached"`
}

type RestartPolicyKind string

const (
	RestartNever     RestartPolicyKind = "never"
	RestartOnFailure RestartPolicyKind = "on-failure"
	RestartAlways    RestartPolicyKind = "always"
)

type RestartPolicy struct {
	Kind      RestartPolicyKind `json:"kind"`
	ExitCodes []int             `json:"exitCodes,omitempty"`
}

type WorkloadActionKind string

const (
	WorkloadActionExec WorkloadActionKind = "exec"
	WorkloadActionHTTP WorkloadActionKind = "http"
	WorkloadActionTCP  WorkloadActionKind = "tcp"
	WorkloadActionLog  WorkloadActionKind = "log"
)

type WorkloadAction struct {
	Kind         WorkloadActionKind `json:"kind"`
	Command      []string           `json:"command,omitempty"`
	Port         int                `json:"port,omitempty"`
	Path         string             `json:"path,omitempty"`
	ExpectStatus int                `json:"expectStatus,omitempty"`
	Pattern      string             `json:"pattern,omitempty"`
}

type WorkloadHook struct {
	Action         WorkloadAction `json:"action"`
	TimeoutSeconds int            `json:"timeoutSeconds"`
}

type WorkloadSave struct {
	Prepare        []WorkloadAction `json:"prepare"`
	Resume         []WorkloadAction `json:"resume,omitempty"`
	TimeoutSeconds int              `json:"timeoutSeconds"`
}

type WorkloadReadiness struct {
	Probe             WorkloadAction `json:"probe"`
	StartGraceSeconds int            `json:"startGraceSeconds"`
	IntervalSeconds   int            `json:"intervalSeconds"`
}

type WorkloadSpec struct {
	StopSignal             string             `json:"stopSignal,omitempty"`
	StopGracePeriodSeconds *int               `json:"stopGracePeriodSeconds,omitempty"`
	RestartPolicy          *RestartPolicy     `json:"restartPolicy,omitempty"`
	PostStart              *WorkloadHook      `json:"postStart,omitempty"`
	PreStop                *WorkloadHook      `json:"preStop,omitempty"`
	Save                   *WorkloadSave      `json:"save,omitempty"`
	Readiness              *WorkloadReadiness `json:"readiness,omitempty"`
}

type SavePhase string

const (
	SavePhasePrepare SavePhase = "prepare"
	SavePhaseResume  SavePhase = "resume"
)

type WorkloadStopRequest struct {
	GraceSeconds int    `json:"graceSeconds"`
	Signal       string `json:"signal"`
}

type WorkloadSaveRequest struct {
	Phase SavePhase `json:"phase"`
}

type WorkloadReadinessStatus struct {
	Ready   bool       `json:"ready"`
	ReadyAt *time.Time `json:"readyAt,omitempty"`
}

func (spec *WorkloadSpec) EffectiveRestartPolicy() RestartPolicy {
	if spec == nil || spec.RestartPolicy == nil {
		return RestartPolicy{Kind: RestartOnFailure}
	}
	return *spec.RestartPolicy
}

func (spec *WorkloadSpec) StopGrace() time.Duration {
	if spec == nil || spec.StopGracePeriodSeconds == nil {
		return DefaultWorkloadStopGrace
	}
	return ClampStopGrace(time.Duration(*spec.StopGracePeriodSeconds) * time.Second)
}

func ClampStopGrace(grace time.Duration) time.Duration {
	return min(max(grace, 0), MaximumWorkloadStopGrace)
}

func ResolveStopSignal(specSignal, imageSignal string) string {
	if specSignal != "" {
		return specSignal
	}
	if imageSignal != "" {
		return imageSignal
	}
	return DefaultWorkloadStopSignal
}

func (policy RestartPolicy) ShouldRestart(reason TerminationReason, exitCode *int) bool {
	switch policy.Kind {
	case RestartAlways:
		return true
	case RestartNever:
		return false
	case RestartOnFailure:
		if reason != TerminationFailed && reason != TerminationOOMKilled {
			return false
		}
		if len(policy.ExitCodes) == 0 || exitCode == nil {
			return len(policy.ExitCodes) == 0
		}
		return slices.Contains(policy.ExitCodes, *exitCode)
	default:
		return false
	}
}

func (spec *WorkloadSpec) Validate() error {
	if spec == nil {
		return nil
	}
	if err := ValidateWorkloadStopSignal(spec.StopSignal); err != nil {
		return err
	}
	if spec.StopGracePeriodSeconds != nil && (*spec.StopGracePeriodSeconds < 0 || time.Duration(*spec.StopGracePeriodSeconds)*time.Second > MaximumWorkloadStopGrace) {
		return fmt.Errorf("workload stop grace period %d s is outside 0-%d s", *spec.StopGracePeriodSeconds, int(MaximumWorkloadStopGrace.Seconds()))
	}
	if spec.RestartPolicy != nil && !slices.Contains([]RestartPolicyKind{RestartNever, RestartOnFailure, RestartAlways}, spec.RestartPolicy.Kind) {
		return fmt.Errorf("unsupported workload restart policy %q", spec.RestartPolicy.Kind)
	}
	return spec.validateHooks()
}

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
	"errors"
	"fmt"
	"slices"
	"time"
)

const (
	MaximumReportedCount = 1<<53 - 1
	minimumReportedYear  = 1970
	maximumReportedYear  = 9999
)

func (record LogRecord) Validate() error {
	if err := ValidateContainerName(record.Container); err != nil {
		return err
	}
	if !slices.Contains([]OutputStream{OutputStdout, OutputStderr, OutputSystem}, record.Stream) {
		return fmt.Errorf("unsupported output stream %q", record.Stream)
	}
	if record.Seq == 0 || record.Seq > MaximumReportedCount {
		return fmt.Errorf("log sequence %d is out of range", record.Seq)
	}
	if len(record.Data) == 0 || len(record.Data) > MaximumLogRecordBytes {
		return fmt.Errorf("a log record must hold 1-%d bytes", MaximumLogRecordBytes)
	}
	return validateReportedTime(&record.Time)
}

func (termination Termination) Validate() error {
	if !slices.Contains(TerminationReasons(), termination.Reason) {
		return fmt.Errorf("unsupported termination reason %q", termination.Reason)
	}
	if termination.ExitCode != nil && !ValidExitCode(*termination.ExitCode) {
		return fmt.Errorf("exit code %d is outside 0-%d", *termination.ExitCode, MaximumWorkloadExitCode)
	}
	if err := validateRestarts(termination.Restarts); err != nil {
		return err
	}
	if err := ValidateStopSignal(termination.Signal); err != nil {
		return err
	}
	return validateReportedTime(&termination.At)
}

func (status PodStatus) Validate(containers []string) error {
	names := make([]string, 0, len(status.Containers))
	for _, container := range status.Containers {
		names = append(names, container.Name)
	}
	if err := validateReportedNames(names, containers); err != nil {
		return err
	}
	for _, container := range status.Containers {
		if err := container.validate(); err != nil {
			return fmt.Errorf("container %q: %w", container.Name, err)
		}
	}
	return validateReportedTime(status.ReadyAt)
}

func (status ContainerStatus) validate() error {
	if !slices.Contains([]ContainerState{ContainerCreated, ContainerRunning, ContainerRestarting, ContainerExited}, status.State) {
		return fmt.Errorf("unsupported state %q", status.State)
	}
	if !slices.Contains([]ContainerHealth{"", ContainerHealthStarting, ContainerHealthHealthy, ContainerHealthUnhealthy}, status.Health) {
		return fmt.Errorf("unsupported health %q", status.Health)
	}
	if len(status.HealthFailure) > MaximumHealthFailureBytes {
		return fmt.Errorf("health failure is longer than %d bytes", MaximumHealthFailureBytes)
	}
	for _, restarts := range []int{status.Restarts, status.RestartAttempts} {
		if err := validateRestarts(restarts); err != nil {
			return err
		}
	}
	if status.Termination != nil {
		if err := status.Termination.Validate(); err != nil {
			return err
		}
	}
	return validateReportedTime(status.ReadyAt)
}

func (stats PodStats) Validate(containers []string) error {
	names := make([]string, 0, len(stats.Containers))
	for _, container := range stats.Containers {
		names = append(names, container.Name)
	}
	if err := validateReportedNames(names, containers); err != nil {
		return err
	}
	for _, container := range stats.Containers {
		if slices.Max(container.counters()) > MaximumReportedCount {
			return fmt.Errorf("container %q reports a counter above %d", container.Name, MaximumReportedCount)
		}
	}
	return validateReportedTime(&stats.SampledAt)
}

func (stats ContainerStats) counters() []uint64 {
	return []uint64{
		stats.CPUUsageMicros, stats.MemoryBytes, stats.MemoryLimitBytes, stats.BlockReadBytes, stats.BlockWriteBytes,
		stats.NetworkRxBytes, stats.NetworkTxBytes, stats.Pids,
	}
}

func ValidExitCode(code int) bool {
	return code >= 0 && code <= MaximumWorkloadExitCode
}

func validateReportedNames(reported, containers []string) error {
	for index, name := range reported {
		if !slices.Contains(containers, name) {
			return fmt.Errorf("container %q is not part of the pod", name)
		}
		if slices.Contains(reported[:index], name) {
			return fmt.Errorf("container %q is reported twice", name)
		}
	}
	return nil
}

func validateRestarts(restarts int) error {
	if restarts < 0 || restarts > MaximumReportedCount {
		return fmt.Errorf("restart count %d is out of range", restarts)
	}
	return nil
}

func validateReportedTime(reported *time.Time) error {
	if reported == nil {
		return nil
	}
	if year := reported.UTC().Year(); year < minimumReportedYear || year > maximumReportedYear {
		return errors.New("a reported time is out of range")
	}
	return nil
}

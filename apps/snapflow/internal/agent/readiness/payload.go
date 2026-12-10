// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package readiness

import (
	"context"
	"fmt"
	"math"
	"strings"

	"github.com/snapflowio/snapflow/internal/workloads/sandboxruntime"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const maximumReasonLength = 1024

type Runtime interface {
	Health(context.Context) []sandboxruntime.ServiceHealth
	Capabilities(context.Context) (sandboxruntime.Capabilities, error)
}

type PayloadConfig struct {
	State            apiclient.MachineReadinessState
	Reason           string
	Version          string
	Runtime          Runtime
	Collector        Collector
	SSHHostPublicKey string
	InventoryDigest  string
}

type HostMetrics struct {
	CPULoadAverage        float64
	CPUUsagePercentage    float64
	MemoryUsagePercentage float64
	DiskUsagePercentage   float64
	AllocatedCPU          float64
	AllocatedMemoryMiB    int64
	AllocatedDiskGiB      float64
	SupportCPU            float64
	SupportMemoryMiB      int64
	SupportDiskGiB        float64
	SnapshotCount         int
	CPUCapacity           float64
	AllocatableMemoryMiB  int64
	VMMemoryOverheadMiB   int64
	VCPUGranularity       int64
	DiskCapacityGiB       float64
	GPUCapacity           int
	StartedSandboxCount   int
}

type Collector interface {
	Collect(context.Context) (*HostMetrics, error)
}

func BuildPayload(ctx context.Context, cfg PayloadConfig) (apiclient.MachineHealthcheck, error) {
	payload := Healthcheck(cfg.Version, cfg.State, cfg.Reason)
	payload.SshHostPublicKey = optional(cfg.SSHHostPublicKey)
	payload.InventoryDigest = optional(cfg.InventoryDigest)

	serviceHealth := cfg.Runtime.Health(ctx)
	health := make([]apiclient.MachineServiceHealth, 0, len(serviceHealth))
	for _, service := range serviceHealth {
		item := apiclient.MachineServiceHealth{ServiceName: service.Name, Healthy: service.Healthy}
		if service.Error != nil {
			reason := boundedReason(service.Error.Error())
			item.ErrorReason = &reason
		}
		health = append(health, item)
	}
	payload.ServiceHealth = &health

	capabilities, err := cfg.Runtime.Capabilities(ctx)
	if err != nil {
		return apiclient.MachineHealthcheck{}, fmt.Errorf("collect runtime capabilities: %w", err)
	}
	apiCapabilities, err := toAPICapabilities(capabilities)
	if err != nil {
		return apiclient.MachineHealthcheck{}, err
	}
	payload.RuntimeCapabilities = &apiCapabilities

	measurement, err := cfg.Collector.Collect(ctx)
	if err != nil {
		return apiclient.MachineHealthcheck{}, fmt.Errorf("collect machine metrics: %w", err)
	}
	payload.Metrics = &apiclient.MachineHealthMetrics{
		CurrentCpuUsagePercentage:    measurement.CPUUsagePercentage,
		CurrentMemoryUsagePercentage: measurement.MemoryUsagePercentage,
		CurrentDiskUsagePercentage:   measurement.DiskUsagePercentage,
		CurrentAllocatedCpu:          measurement.AllocatedCPU,
		CurrentAllocatedMemoryMiB:    metricInt32(measurement.AllocatedMemoryMiB),
		CurrentAllocatedDiskGiB:      measurement.AllocatedDiskGiB,
		CurrentSupportCpu:            measurement.SupportCPU,
		CurrentSupportMemoryMiB:      metricInt32(measurement.SupportMemoryMiB),
		CurrentSupportDiskGiB:        measurement.SupportDiskGiB,
		CurrentSnapshotCount:         metricInt32(measurement.SnapshotCount),
		CurrentStartedSandboxes:      metricInt32(measurement.StartedSandboxCount),
		Cpu:                          measurement.CPUCapacity,
		AllocatableMemoryMiB:         metricInt32(measurement.AllocatableMemoryMiB),
		VmMemoryOverheadMiB:          metricInt32(measurement.VMMemoryOverheadMiB),
		VcpuGranularity:              metricInt32(measurement.VCPUGranularity),
		DiskGiB:                      measurement.DiskCapacityGiB,
		PassthroughGpuCount:          metricInt32(measurement.GPUCapacity),
	}
	return payload, nil
}

func Healthcheck(version string, state apiclient.MachineReadinessState, reason string) apiclient.MachineHealthcheck {
	return apiclient.MachineHealthcheck{
		AppVersion: version,
		Readiness:  apiclient.MachineReadiness{State: state, Reason: optional(boundedReason(reason))},
	}
}

func Unhealthy(version, service string, cause error) apiclient.MachineHealthcheck {
	payload := Healthcheck(version, apiclient.MachineReadinessStateReady, "")
	reason := boundedReason(cause.Error())
	payload.ServiceHealth = &[]apiclient.MachineServiceHealth{{ServiceName: service, Healthy: false, ErrorReason: &reason}}
	return payload
}

func boundedReason(reason string) string {
	runes := []rune(strings.TrimSpace(reason))
	if len(runes) <= maximumReasonLength {
		return string(runes)
	}
	return string(runes[:maximumReasonLength])
}

func metricInt32[T ~int | ~int64](value T) int32 {
	return int32(max(min(value, math.MaxInt32), 0))
}

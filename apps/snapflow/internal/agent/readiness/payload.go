// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package readiness

import (
	"context"
	"errors"
	"fmt"
	"math"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/workloads/vmruntime"
	"github.com/snapflowio/snapflow/internal/workloads/workload"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const (
	readinessSchema     = "MachineReadiness"
	serviceHealthSchema = "MachineServiceHealth"
	gpuCardSchema       = "ReportedGpuCard"
	reasonProperty      = "reason"
	errorReasonProperty = "errorReason"
)

type Limits struct {
	reason             int
	serviceErrorReason int
	gpuCardReason      int
}

func ContractLimits() (Limits, error) {
	reason, reasonErr := apivalidation.MaximumLength(readinessSchema, reasonProperty)
	serviceErrorReason, serviceErr := apivalidation.MaximumLength(serviceHealthSchema, errorReasonProperty)
	gpuCardReason, gpuCardErr := apivalidation.MaximumLength(gpuCardSchema, reasonProperty)
	if err := errors.Join(reasonErr, serviceErr, gpuCardErr); err != nil {
		return Limits{}, err
	}
	return Limits{reason: reason, serviceErrorReason: serviceErrorReason, gpuCardReason: gpuCardReason}, nil
}

type Runtime interface {
	Health(context.Context) []vmruntime.ServiceHealth
	Capabilities(context.Context) (vmruntime.Capabilities, error)
}

type PayloadConfig struct {
	State            apiclient.MachineReadinessState
	Reason           string
	Version          string
	Runtime          Runtime
	Collector        Collector
	SSHHostPublicKey string
	InventoryDigest  string
	Limits           Limits
}

type HostMetrics struct {
	CPULoadAverage         float64
	CPUUsagePercentage     float64
	MemoryUsagePercentage  float64
	DiskUsagePercentage    float64
	AllocatedCPU           float64
	AllocatedMemoryMiB     int64
	AllocatedDiskGiB       float64
	SupportCPU             float64
	SupportMemoryMiB       int64
	SupportDiskGiB         float64
	SnapshotCount          int
	CPUCapacity            float64
	AllocatableMemoryMiB   int64
	VMMemoryOverheadMiB    int64
	VCPUGranularity        int64
	SharesCoresAcrossTeams bool
	DiskCapacityGiB        float64
	GPUCards               []microvm.GPUCard
	HostPresent            bool
	StartedWorkloadCount   int
}

type Collector interface {
	Collect(context.Context) (*HostMetrics, error)
}

func BuildPayload(ctx context.Context, cfg PayloadConfig) (apiclient.MachineHealthcheck, error) {
	payload := Healthcheck(cfg.Version, cfg.State, cfg.Reason, cfg.Limits)
	payload.SshHostPublicKey = optional(cfg.SSHHostPublicKey)
	payload.InventoryDigest = optional(cfg.InventoryDigest)

	serviceHealth := cfg.Runtime.Health(ctx)
	health := make([]apiclient.MachineServiceHealth, 0, len(serviceHealth))
	for _, service := range serviceHealth {
		item := apiclient.MachineServiceHealth{ServiceName: service.Name, Healthy: service.Healthy}
		if service.Error != nil {
			reason := workload.BoundedReason(service.Error.Error(), cfg.Limits.serviceErrorReason)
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
		CurrentStartedWorkloads:      metricInt32(measurement.StartedWorkloadCount),
		Cpu:                          measurement.CPUCapacity,
		AllocatableMemoryMiB:         metricInt32(measurement.AllocatableMemoryMiB),
		VmMemoryOverheadMiB:          metricInt32(measurement.VMMemoryOverheadMiB),
		VcpuGranularity:              metricInt32(measurement.VCPUGranularity),
		SharesCoresAcrossTeams:       measurement.SharesCoresAcrossTeams,
		DiskGiB:                      measurement.DiskCapacityGiB,
		GpuCards:                     toAPICards(measurement.GPUCards, cfg.Limits.gpuCardReason),
		HostPresent:                  measurement.HostPresent,
	}
	return payload, nil
}

func Healthcheck(
	version string,
	state apiclient.MachineReadinessState,
	reason string,
	limits Limits,
) apiclient.MachineHealthcheck {
	return apiclient.MachineHealthcheck{
		AppVersion: version,
		Readiness: apiclient.MachineReadiness{
			State:  state,
			Reason: optional(workload.BoundedReason(reason, limits.reason)),
		},
	}
}

func Unhealthy(version, service string, cause error, limits Limits) apiclient.MachineHealthcheck {
	payload := Healthcheck(version, apiclient.MachineReadinessStateReady, "", limits)
	reason := workload.BoundedReason(cause.Error(), limits.serviceErrorReason)
	payload.ServiceHealth = &[]apiclient.MachineServiceHealth{{ServiceName: service, Healthy: false, ErrorReason: &reason}}
	return payload
}

func metricInt32[T ~int | ~int64](value T) int32 {
	return int32(max(min(value, math.MaxInt32), 0))
}

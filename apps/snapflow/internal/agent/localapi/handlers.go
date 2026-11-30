// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package localapi

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"time"

	"github.com/snapflowio/snapflow/internal/agent/localapi/contract"
	"github.com/snapflowio/snapflow/internal/agent/readiness"
	sandboxruntime "github.com/snapflowio/snapflow/internal/workloads/runtime"
)

const (
	healthStatusOK       = "ok"
	serviceHealthTimeout = 2 * time.Second
	contentTypeHeader    = "Content-Type"
	contentTypeJSON      = "application/json"
)

type metricsCollector interface {
	Collect(context.Context) (*readiness.HostMetrics, error)
}

type runtimeHealth interface {
	Health(context.Context) []sandboxruntime.ServiceHealth
}

type handlers struct {
	logger  *slog.Logger
	metrics metricsCollector
	runtime runtimeHealth
	version string
}

func (handlers *handlers) health(writer http.ResponseWriter, request *http.Request) {
	handlers.writeJSON(writer, request, contract.HealthResponse{Status: healthStatusOK, Version: handlers.version})
}

func (handlers *handlers) machineInfo(writer http.ResponseWriter, request *http.Request) {
	requestContext := request.Context()
	metrics, err := handlers.metrics.Collect(requestContext)
	if err != nil {
		handlers.logger.WarnContext(requestContext, "Failed to collect machine metrics", "error", err)
		http.Error(writer, err.Error(), http.StatusInternalServerError)
		return
	}
	healthContext, cancel := context.WithTimeout(requestContext, serviceHealthTimeout)
	defer cancel()
	handlers.writeJSON(writer, request, MachineInfoResponse{
		ServiceHealth: toServiceInfo(handlers.runtime.Health(healthContext)),
		Metrics: &MachineMetrics{
			CurrentCpuLoadAverage:        float64(metrics.CPULoadAverage),
			CurrentCpuUsagePercentage:    float64(metrics.CPUUsagePercentage),
			CurrentMemoryUsagePercentage: float64(metrics.MemoryUsagePercentage),
			CurrentDiskUsagePercentage:   float64(metrics.DiskUsagePercentage),
			CurrentAllocatedCpu:          float64(metrics.AllocatedCPU),
			CurrentAllocatedMemoryMiB:    metrics.AllocatedMemoryMiB,
			CurrentAllocatedDiskGiB:      float64(metrics.AllocatedDiskGiB),
			CurrentSnapshotCount:         int(metrics.SnapshotCount),
			CurrentStartedSandboxes:      int64(metrics.StartedSandboxCount),
		},
		AppVersion: handlers.version,
	})
}

func (handlers *handlers) writeJSON(writer http.ResponseWriter, request *http.Request, body any) {
	writer.Header().Set(contentTypeHeader, contentTypeJSON)
	if err := json.NewEncoder(writer).Encode(body); err != nil {
		handlers.logger.WarnContext(request.Context(), "Failed to write the Snapflow API response",
			"path", request.URL.Path, "error", err)
	}
}

func toServiceInfo(services []sandboxruntime.ServiceHealth) []*MachineServiceInfo {
	infos := make([]*MachineServiceInfo, 0, len(services))
	for _, service := range services {
		info := &MachineServiceInfo{ServiceName: service.Name, Healthy: service.Healthy}
		if service.Error != nil {
			reason := service.Error.Error()
			info.ErrorReason = &reason
		}
		infos = append(infos, info)
	}
	return infos
}

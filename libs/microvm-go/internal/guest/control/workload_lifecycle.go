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

package guestcontrol

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

const maxWorkloadLifecycleRequestBytes = 4 * 1024

func longRunningControlRoute(path string) bool {
	return slices.Contains([]string{
		guest.ProtocolPath(protocol.WorkloadStopRoute),
		guest.ProtocolPath(protocol.WorkloadKillRoute),
		guest.ProtocolPath(protocol.WorkloadSaveRoute),
		guest.ProtocolPath(protocol.PodExecRoute),
		guest.ProtocolPath(protocol.PodArchiveRoute),
		guest.ProtocolPath(protocol.PodExtractRoute),
		guest.ProtocolPath(protocol.ContainerRestartRoute),
		guest.ProtocolPath(protocol.LogsStreamRoute),
	}, path)
}

func (s *Server) stopWorkload(c *echo.Context) error {
	var request guest.WorkloadStopRequest
	if err := decodeBoundedJSON(c, &request, maxWorkloadLifecycleRequestBytes); err != nil || request.Validate() != nil {
		return writeProblem(c, http.StatusBadRequest, "WORKLOAD_STOP_INVALID", "Workload stop request is invalid", false, nil)
	}
	if s.pod == nil {
		return workloadControlUnavailable(c)
	}
	grace := time.Duration(request.GraceSeconds) * time.Second
	ctx, cancel := context.WithTimeout(c.Request().Context(), grace+guest.GPUReleaseTimeout+guest.WorkloadDrainResponseMargin)
	defer cancel()
	termination, err := s.pod.StopWorkload(ctx, request)
	if err != nil {
		return internalError(fmt.Errorf("stop workload: %w", err))
	}
	return c.JSON(http.StatusOK, termination)
}

func (s *Server) killWorkload(c *echo.Context) error {
	if s.pod == nil {
		return workloadControlUnavailable(c)
	}
	if err := s.pod.KillWorkload(c.Request().Context()); err != nil {
		return internalError(fmt.Errorf("kill workload: %w", err))
	}
	return c.NoContent(http.StatusNoContent)
}

func (s *Server) saveWorkload(c *echo.Context) error {
	var request guest.WorkloadSaveRequest
	if err := decodeBoundedJSON(c, &request, maxWorkloadLifecycleRequestBytes); err != nil || request.Validate() != nil {
		return writeProblem(c, http.StatusBadRequest, "WORKLOAD_SAVE_INVALID", "Workload save request is invalid", false, nil)
	}
	if s.pod == nil {
		return workloadControlUnavailable(c)
	}
	ctx, cancel := context.WithTimeout(c.Request().Context(), guest.MaximumWorkloadSaveTimeout+guest.WorkloadDrainResponseMargin)
	defer cancel()
	if err := s.pod.SaveWorkload(ctx, request.Phase); err != nil {
		return writeProblem(c, http.StatusConflict, "WORKLOAD_SAVE_FAILED", "Workload save hook failed: "+err.Error(), false, nil)
	}
	return c.NoContent(http.StatusNoContent)
}

func workloadControlUnavailable(c *echo.Context) error {
	return writeProblem(c, http.StatusServiceUnavailable, "WORKLOAD_CONTROL_UNAVAILABLE", "Workload lifecycle control is unavailable", true, retryAfterDetails())
}

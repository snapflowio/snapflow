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

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/guest"
)

func (s *Server) podStats(c *echo.Context) error {
	if s.pod == nil {
		return c.JSON(http.StatusOK, guest.PodStats{Containers: []guest.ContainerStats{}})
	}
	return c.JSON(http.StatusOK, s.pod.PodStats())
}

func (s *Server) restartContainer(c *echo.Context) error {
	var request guest.ContainerRestartRequest
	if err := decodeBoundedJSON(c, &request, maxWorkloadLifecycleRequestBytes); err != nil || request.Validate() != nil {
		return writeProblem(c, http.StatusBadRequest, "CONTAINER_RESTART_INVALID", "Container restart request is invalid", false, nil)
	}
	if s.pod == nil {
		return workloadControlUnavailable(c)
	}
	ctx, cancel := context.WithTimeout(c.Request().Context(), guest.MaximumWorkloadStopGrace+guest.WorkloadDrainResponseMargin)
	defer cancel()
	if err := s.pod.RestartContainer(ctx, request.Container); err != nil {
		return writeControlError(c, fmt.Errorf("restart container %q: %w", request.Container, err), nil)
	}
	return writeReceipt(c, "restarting", request)
}

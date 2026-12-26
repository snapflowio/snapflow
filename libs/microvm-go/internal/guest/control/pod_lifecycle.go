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
	"io"
	"net/http"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
)

type PodController interface {
	StopWorkload(ctx context.Context, request guest.WorkloadStopRequest) (guest.Termination, error)
	KillWorkload(ctx context.Context) error
	SaveWorkload(ctx context.Context, phase guest.SavePhase) error
	PodStatus() guest.PodStatus
	PodStats() guest.PodStats
	RestartContainer(ctx context.Context, name string) error
	ExecContainer(ctx context.Context, request microvm.ExecRequest, stdin io.Reader, stdout, stderr io.Writer) (microvm.ExecResult, error)
	ArchiveVolume(ctx context.Context, request microvm.VolumeArchive, sink io.Writer) error
	ExtractVolume(ctx context.Context, path string, source io.Reader) error
	ApplyIdentity(hostname, machineID string) error
	VolumeMountSource(mountPath string) (string, bool)
}

func (s *Server) podStatus(c *echo.Context) error {
	if s.pod == nil {
		return c.JSON(http.StatusOK, guest.PodStatus{})
	}
	return c.JSON(http.StatusOK, s.pod.PodStatus())
}

func (s *Server) volumeMountSource(mountPath string) string {
	if s.pod == nil {
		return mountPath
	}
	if source, found := s.pod.VolumeMountSource(mountPath); found {
		return source
	}
	return mountPath
}

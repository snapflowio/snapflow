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
	"crypto/ed25519"
	"crypto/subtle"
	"fmt"
	"log/slog"
	"net/http"
	"sync"

	"github.com/labstack/echo/v5"
	"github.com/labstack/echo/v5/middleware"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control/guestsystem"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

type Server struct {
	config           *guestconfig.Store
	logger           *slog.Logger
	secretPaths      secretEnvironmentPaths
	workloadMu       sync.Mutex
	quiesceMu        sync.Mutex
	system           guestsystem.GuestSystem
	filesystem       guestsystem.FilesystemQuiescer
	filesystemFrozen bool
	rootFreeze       rootFreezeGuard
	volumes          volumeFreeze
	sessionMu        sync.Mutex
	guestSessions    map[string]guestSession
	guestPublicKey   ed25519.PublicKey
	guestPrivateKey  ed25519.PrivateKey
	buildDigest      string
	credentialRoot   string
	pod              PodController
	logs             LogReader
}

type secretEnvironmentPaths struct {
	pending string
	applied string
	started string
}

func defaultSecretEnvironmentPaths() secretEnvironmentPaths {
	return secretEnvironmentPaths{
		pending: protocol.WorkloadSecretsPath,
		applied: protocol.WorkloadSecretsAppliedPath,
		started: protocol.WorkloadStartedPath,
	}
}

func NewServer(platform guestconfig.Platform, config *guestconfig.Store, logger *slog.Logger, pod PodController, logs LogReader) (*Server, error) {
	if config == nil {
		return nil, fmt.Errorf("guest init config store is required")
	}
	publicKey, privateKey, err := newGuestEphemeralKey()
	if err != nil {
		return nil, err
	}
	buildDigest, err := executableDigest()
	if err != nil {
		return nil, err
	}
	system := guestsystem.PlatformSystem{Platform: platform}
	return &Server{
		buildDigest:     buildDigest,
		logger:          logger,
		config:          config,
		secretPaths:     defaultSecretEnvironmentPaths(),
		system:          system,
		filesystem:      system.Quiescer(guestsystem.PodOverlayMountPath),
		guestSessions:   make(map[string]guestSession),
		guestPublicKey:  publicKey,
		guestPrivateKey: privateKey,
		credentialRoot:  guest.ServiceCredentialRoot,
		pod:             pod,
		logs:            logs,
	}, nil
}

func (s *Server) Handler() http.Handler {
	e := echo.NewWithConfig(echo.Config{HTTPErrorHandler: s.typedHTTPErrorHandler})
	e.Use(middleware.Recover())
	e.Use(boundedControlRequests())
	e.Use(s.authenticate)
	e.Use(s.requireSession)
	e.POST(guest.ProtocolPath(protocol.SessionRoute), s.createSession)
	e.GET(guest.ProtocolPath(protocol.ReadyRoute), s.ready)
	e.GET(guest.ProtocolPath(protocol.WorkloadReadyRoute), s.workloadReady)
	e.POST(guest.ProtocolPath(protocol.RestoreRoute), s.restore)
	e.POST(guest.ProtocolPath(protocol.ForkPrepareRoute), s.prepareFork)
	e.POST(guest.ProtocolPath(protocol.ForkResumeRoute), s.resumeFork)
	e.POST(guest.ProtocolPath(protocol.SecretsApplyRoute), s.applySecrets)
	e.POST(guest.ProtocolPath(protocol.VolumesFreezeRoute), s.freezeVolumes)
	e.POST(guest.ProtocolPath(protocol.VolumesThawRoute), s.thawVolumes)
	e.POST(guest.ProtocolPath(protocol.VolumesFreezeRenewRoute), s.renewVolumeFreeze)
	e.POST(guest.ProtocolPath(protocol.WorkloadStopRoute), s.stopWorkload)
	e.POST(guest.ProtocolPath(protocol.WorkloadKillRoute), s.killWorkload)
	e.POST(guest.ProtocolPath(protocol.WorkloadSaveRoute), s.saveWorkload)
	e.GET(guest.ProtocolPath(protocol.PodStatusRoute), s.podStatus)
	e.POST(guest.ProtocolPath(protocol.PodExecRoute), s.execContainer)
	e.POST(guest.ProtocolPath(protocol.PodArchiveRoute), s.archiveVolume)
	e.POST(guest.ProtocolPath(protocol.PodExtractRoute), s.extractVolume)
	e.GET(guest.ProtocolPath(protocol.PodStatsRoute), s.podStats)
	e.POST(guest.ProtocolPath(protocol.ContainerRestartRoute), s.restartContainer)
	e.GET(guest.ProtocolPath(protocol.LogsStreamRoute), logHandler{reader: s.logs}.serve)
	return e
}

func (s *Server) typedHTTPErrorHandler(c *echo.Context, err error) {
	response, unwrapErr := echo.UnwrapResponse(c.Response())
	if unwrapErr == nil && response.Committed {
		return
	}
	status := http.StatusInternalServerError
	code := "GUEST_CONTROL_INTERNAL"
	message := "Guest control request failed"
	if httpStatus := echo.StatusCode(err); httpStatus >= 400 && httpStatus < 500 {
		status = httpStatus
		code = "GUEST_CONTROL_REQUEST_REJECTED"
		message = http.StatusText(status)
	} else {
		s.logger.ErrorContext(c.Request().Context(), "guest control request failed", "error", err)
	}
	if writeErr := writeProblem(
		c,
		status,
		code,
		message,
		false,
		nil,
	); writeErr != nil {
		s.logger.ErrorContext(c.Request().Context(), "write guest control problem response", "error", writeErr)
	}
}

func (s *Server) authenticate(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		expected := s.config.Snapshot().ControlAuthToken
		actual := c.Request().Header.Get(protocol.TokenHeader)
		if len(expected) == 0 || len(actual) != len(expected) || subtle.ConstantTimeCompare([]byte(actual), []byte(expected)) != 1 {
			return writeProblem(c, http.StatusUnauthorized, "CONTROL_CREDENTIAL_INVALID", "Instance control credential is invalid", false, nil)
		}
		return next(c)
	}
}

func internalError(err error) error {
	return echo.NewHTTPError(http.StatusInternalServerError, err.Error()).Wrap(err)
}

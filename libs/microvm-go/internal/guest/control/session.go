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
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

const (
	guestSessionLifetime = 15 * time.Minute
	maximumGuestSessions = 32
	selfExecutablePath   = "/proc/self/exe"
)

type guestSession struct {
	response protocol.SessionResponse
	expires  time.Time
}

func newGuestEphemeralKey() (ed25519.PublicKey, ed25519.PrivateKey, error) {
	publicKey, privateKey, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		return nil, nil, fmt.Errorf("generate guest session key: %w", err)
	}
	return publicKey, privateKey, nil
}

func (s *Server) createSession(c *echo.Context) error {
	var request protocol.SessionRequest
	if err := decodeBoundedJSON(c, &request, maxSessionRequestBytes); err != nil {
		return writeProblem(c, http.StatusBadRequest, "GUEST_SESSION_REQUEST_INVALID", "Guest session request is invalid", false, nil)
	}
	response, err := s.issueSession(request)
	if err != nil {
		return writeControlError(c, err, nil)
	}
	return c.JSON(http.StatusOK, response)
}

func (s *Server) issueSession(request protocol.SessionRequest) (protocol.SessionResponse, error) {
	if err := protocol.ValidateSessionRequest(request); err != nil {
		return protocol.SessionResponse{}, err
	}
	bootID, err := readGuestBootID()
	if err != nil {
		return protocol.SessionResponse{}, err
	}
	configIdentity := s.config.Snapshot()
	now := time.Now().UTC()
	s.sessionMu.Lock()
	defer s.sessionMu.Unlock()
	identity := protocol.SessionIdentity{
		ProtocolVersion:  guest.ProtocolVersion,
		BuildDigest:      s.buildDigest,
		BootID:           bootID,
		InstanceID:       configIdentity.InstanceID,
		GenerationID:     configIdentity.GenerationID,
		MachineSessionID: request.MachineSessionID,
		GuestSessionID:   uuid.NewString(),
		GuestPublicKey:   base64.RawURLEncoding.EncodeToString(s.guestPublicKey),
		GuestKeyID:       protocol.GuestKeyID(s.guestPublicKey),
		ExpiresAt:        now.Add(guestSessionLifetime).Format(time.RFC3339Nano),
	}
	message, err := protocol.GuestSessionSigningMessage(identity)
	if err != nil {
		return protocol.SessionResponse{}, err
	}
	response := protocol.SessionResponse{
		SessionIdentity: identity,
		Algorithm:       protocol.GuestSessionSignatureAlgorithm,
		Signature:       base64.RawURLEncoding.EncodeToString(ed25519.Sign(s.guestPrivateKey, message)),
	}
	for id, session := range s.guestSessions {
		if !session.expires.After(now) {
			delete(s.guestSessions, id)
			continue
		}
		if session.expires.Sub(now) > protocol.SessionRenewalMargin &&
			session.response.MachineSessionID == request.MachineSessionID &&
			session.response.InstanceID == configIdentity.InstanceID &&
			session.response.GenerationID == configIdentity.GenerationID &&
			session.response.GuestKeyID == protocol.GuestKeyID(s.guestPublicKey) {
			return session.response, nil
		}
	}
	if len(s.guestSessions) >= maximumGuestSessions {
		return protocol.SessionResponse{}, &guest.ControlProblem{
			Status: http.StatusServiceUnavailable, Code: "GUEST_SESSION_CAPACITY_EXCEEDED",
			Message: "Guest session capacity is temporarily exhausted", Retryable: true, Details: retryAfterDetails(),
		}
	}
	s.guestSessions[response.GuestSessionID] = guestSession{response: response, expires: now.Add(guestSessionLifetime)}
	return response, nil
}

func (s *Server) requireSession(next echo.HandlerFunc) echo.HandlerFunc {
	return func(c *echo.Context) error {
		if c.Path() == "" || c.Path() == guest.ProtocolPath(protocol.SessionRoute) || c.Path() == guest.ProtocolPath(protocol.RestoreRoute) {
			return next(c)
		}
		guestSessionID := c.Request().Header.Get(protocol.GuestSessionHeader)
		machineSessionID := c.Request().Header.Get(protocol.MachineSessionHeader)
		s.sessionMu.Lock()
		session, exists := s.guestSessions[guestSessionID]
		activeGuestKeyID := protocol.GuestKeyID(s.guestPublicKey)
		if exists && !session.expires.After(time.Now()) {
			delete(s.guestSessions, guestSessionID)
			exists = false
		}
		s.sessionMu.Unlock()
		identity := s.config.Snapshot()
		if !exists || session.response.MachineSessionID != machineSessionID ||
			session.response.GuestKeyID != activeGuestKeyID ||
			session.response.InstanceID != identity.InstanceID ||
			session.response.GenerationID != identity.GenerationID {
			return writeProblem(c, http.StatusUnauthorized, protocol.GuestSessionInvalidCode, "Guest session is missing, expired, or no longer bound to this guest identity", false, nil)
		}
		return next(c)
	}
}

func readGuestBootID() (string, error) {
	data, err := os.ReadFile("/proc/sys/kernel/random/boot_id")
	if err != nil {
		return "", fmt.Errorf("read guest boot ID: %w", err)
	}
	bootID := strings.TrimSpace(string(data))
	if uuid.Validate(bootID) != nil {
		return "", fmt.Errorf("guest boot ID is invalid")
	}
	return bootID, nil
}

func executableDigest() (string, error) {
	executable, err := os.Open(selfExecutablePath)
	if err != nil {
		return "", fmt.Errorf("open guest init executable: %w", err)
	}
	hash := sha256.New()
	_, copyErr := io.Copy(hash, executable)
	if err := errors.Join(copyErr, executable.Close()); err != nil {
		return "", fmt.Errorf("read guest init executable: %w", err)
	}
	return "sha256:" + hex.EncodeToString(hash.Sum(nil)), nil
}

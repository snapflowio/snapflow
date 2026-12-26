// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package control

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/tunnel-go/reconnect"
)

const (
	renewalFraction        = 2
	minimumRenewalDelay    = 10 * time.Second
	createSessionOperation = "create machine session"
	closeSessionOperation  = "close machine session"
	renewSessionOperation  = "renew machine session"
)

type SessionCredentials struct {
	ID         string
	Generation uint32
}

func (c SessionCredentials) Validate() error {
	if strings.TrimSpace(c.ID) == "" || c.Generation == 0 {
		return errors.New("machine session generation is required")
	}
	return nil
}

type Session struct {
	log       *slog.Logger
	client    *Client
	creds     SessionCredentials
	policy    apiclient.MachineRuntimePolicy
	standing  *apiclient.MachineRevocation
	expiryMu  sync.RWMutex
	expiresAt time.Time
	closeOnce sync.Once
	closeErr  error
}

const machineRevokedCode = "machine_revoked"

var (
	ErrMachineRemoved  = errors.New("this machine was removed in the dashboard")
	ErrMachineRevoked  = errors.New("snapflow revoked this machine after it erased its workloads and volumes")
	ErrRestartRequired = errors.New("the machine's settings changed; restart is required")
)

func CheckRemoved(err error) error {
	switch {
	case apierror.HasCode(err, machineRevokedCode):
		return fmt.Errorf("%w: %w", ErrMachineRevoked, err)
	case apierror.HasStatus(err, http.StatusGone):
		return fmt.Errorf("%w: %w", ErrMachineRemoved, err)
	}
	return err
}

func CreateSession(ctx context.Context, client *Client, machineID string, onRetry RetryObserver) (*Session, error) {
	logger := slog.Default()
	if strings.TrimSpace(machineID) == "" {
		return nil, errors.New("registered machine identity is required")
	}
	return Retry(ctx, onRetry, func() (*Session, error) {
		return createOnce(ctx, logger, client, machineID)
	})
}

func createOnce(
	ctx context.Context,
	logger *slog.Logger,
	client *Client,
	machineID string,
) (*Session, error) {
	machineUUID, err := uuid.Parse(machineID)
	if err != nil {
		return nil, fmt.Errorf("parse machine ID: %w", err)
	}
	result, err := client.CreateMachineSessionWithResponse(ctx, apiclient.CreateMachineSession{MachineId: machineUUID})
	created, err := apierror.Decode(createSessionOperation, result, err, (*apiclient.CreateMachineSessionResult).GetJSON201)
	if err != nil {
		return nil, CheckRemoved(err)
	}
	if created.TokenType != apiclient.MachineSessionTokenTypeDPoP {
		return nil, errors.New("machine session response has an unsupported token type")
	}
	generation := created.Generation
	if generation <= 0 {
		return nil, errors.New("machine session response has an invalid generation")
	}
	credentials := SessionCredentials{
		ID:         created.SessionId.String(),
		Generation: uint32(generation),
	}
	if err := credentials.Validate(); err != nil {
		return nil, fmt.Errorf("invalid machine session response: %w", err)
	}
	if created.ExpiresAt.IsZero() {
		return nil, errors.New("machine session response has no expiration")
	}
	if strings.TrimSpace(created.RuntimePolicy.ConnectionToken) == "" {
		return nil, errors.New("machine session response has no connection token")
	}
	if err := client.ActivateSession(created.Token); err != nil {
		return nil, fmt.Errorf("activate machine session: %w", err)
	}
	return &Session{
		log:       logger.With(slog.String("component", "machine_session")),
		client:    client,
		creds:     credentials,
		policy:    created.RuntimePolicy,
		standing:  created.Revocation,
		expiresAt: created.ExpiresAt,
	}, nil
}

func (s *Session) Credentials() SessionCredentials {
	return s.creds
}

func (s *Session) RuntimePolicy() apiclient.MachineRuntimePolicy {
	return s.policy
}

func (s *Session) Revocation() *apiclient.MachineRevocation {
	return s.standing
}

func (s *Session) Close(ctx context.Context) error {
	s.closeOnce.Do(func() {
		defer s.client.ClearSession()
		result, err := s.client.CloseMachineSessionWithResponse(ctx)
		s.closeErr = apierror.CheckResponse(closeSessionOperation, result, err)
	})
	return s.closeErr
}

func (s *Session) Run(ctx context.Context) error {
	for reconnect.Wait(ctx, s.renewalDelay(time.Now())) {
		if err := s.renewUntilSuccess(ctx); err != nil {
			return err
		}
	}
	return nil
}

func (s *Session) renewUntilSuccess(ctx context.Context) error {
	failures := retryBackoff()
	for {
		expiresAt, err := s.renew(ctx)
		switch {
		case err == nil:
			s.setExpiry(expiresAt)
			s.log.DebugContext(ctx, "Machine session renewed", "expires_at", expiresAt)
			return nil
		case ctx.Err() != nil:
			return nil
		case apierror.IsPermanent(err):
			return err
		}
		s.log.WarnContext(ctx, "Machine session renewal failed; retrying", "error", err)
		if !reconnect.Wait(ctx, failures.Next()) {
			return nil
		}
	}
}

func (s *Session) renew(ctx context.Context) (time.Time, error) {
	result, err := s.client.RenewMachineSessionWithResponse(ctx)
	renewed, err := apierror.Decode(renewSessionOperation, result, err, (*apiclient.RenewMachineSessionResult).GetJSON200)
	if err != nil {
		return time.Time{}, CheckRemoved(err)
	}
	if renewed.ExpiresAt.IsZero() {
		return time.Time{}, errors.New("renew machine session returned no expiration")
	}
	return renewed.ExpiresAt, nil
}

func (s *Session) renewalDelay(now time.Time) time.Duration {
	remaining := time.Until(s.ExpiresAt())
	if !now.IsZero() {
		remaining = s.ExpiresAt().Sub(now)
	}
	delay := remaining / renewalFraction
	if delay < minimumRenewalDelay {
		return minimumRenewalDelay
	}
	return delay
}

func (s *Session) ExpiresAt() time.Time {
	s.expiryMu.RLock()
	defer s.expiryMu.RUnlock()
	return s.expiresAt
}

func (s *Session) setExpiry(value time.Time) {
	s.expiryMu.Lock()
	defer s.expiryMu.Unlock()
	s.expiresAt = value
}

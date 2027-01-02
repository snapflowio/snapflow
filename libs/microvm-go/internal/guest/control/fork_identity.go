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
	"crypto/subtle"
	"errors"
	"fmt"
	"maps"
	"os"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control/guestsystem"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

func (s *Server) prepareFork(c *echo.Context) error {
	s.quiesceMu.Lock()
	defer s.quiesceMu.Unlock()
	if s.filesystemFrozen {
		return writeReceipt(c, "quiesced", nil)
	}
	if err := protocol.CallComponentHooks(c.Request().Context(), s.config.Snapshot().ComponentHooks, guest.LifecycleOperationQuiesce, nil); err != nil {
		resumeErr := protocol.CallComponentHooks(c.Request().Context(), s.config.Snapshot().ComponentHooks, guest.LifecycleOperationResume, nil)
		return internalError(errors.Join(err, resumeErr))
	}
	if err := s.filesystem.Freeze(); err != nil {
		resumeErr := protocol.CallComponentHooks(c.Request().Context(), s.config.Snapshot().ComponentHooks, guest.LifecycleOperationResume, nil)
		return internalError(errors.Join(fmt.Errorf("freeze root filesystem: %w", err), resumeErr))
	}
	s.filesystemFrozen = true
	s.armRootAutoThawLocked()
	if err := writeReceipt(c, "quiesced", nil); err != nil {
		thawErr := s.thawRootLocked()
		resumeErr := protocol.CallComponentHooks(context.Background(), s.config.Snapshot().ComponentHooks, guest.LifecycleOperationResume, nil)
		return errors.Join(err, thawErr, resumeErr)
	}
	return nil
}

func (s *Server) resumeFork(c *echo.Context) error {
	s.quiesceMu.Lock()
	defer s.quiesceMu.Unlock()
	if err := s.thawRootLocked(); err != nil {
		return internalError(err)
	}
	if err := s.resumeComponents(c.Request().Context()); err != nil {
		return internalError(err)
	}
	return writeReceipt(c, "resumed", nil)
}

func (s *Server) thawFilesystemForIdentity() error {
	s.quiesceMu.Lock()
	defer s.quiesceMu.Unlock()
	if err := s.thawRootLocked(); err != nil {
		return fmt.Errorf("thaw root filesystem for restored identity: %w", err)
	}
	return nil
}

func (s *Server) applyRestoredIdentity(ctx context.Context, request protocol.RestoredIdentity) error {
	if err := s.system.ReseedRandom(request.RandomSeed); err != nil {
		return err
	}
	if err := s.thawFilesystemForIdentity(); err != nil {
		return err
	}
	nextGuestPublicKey, nextGuestPrivateKey, err := newGuestEphemeralKey()
	if err != nil {
		return err
	}
	guestKeyInstalled := false
	defer func() {
		if !guestKeyInstalled {
			clear(nextGuestPrivateKey)
		}
	}()
	previous := s.config.Snapshot()
	if err := guestsystem.ApplyIdentity(request.Hostname, request.MachineID); err != nil {
		return err
	}
	if s.pod != nil {
		if err := s.pod.ApplyIdentity(request.Hostname, request.MachineID); err != nil {
			return fmt.Errorf("apply the restored identity to the pod: %w", err)
		}
	}
	if err := s.system.SyncClock(time.Unix(0, request.MachineUnixNano)); err != nil {
		return err
	}
	nextIdentity := guest.Identity{InstanceID: request.InstanceID}
	if err := protocol.CallComponentHooks(ctx, previous.ComponentHooks, guest.LifecycleOperationIdentity, nextIdentity); err != nil {
		rollbackErr := protocol.CallComponentHooks(ctx, previous.ComponentHooks, guest.LifecycleOperationIdentity, guest.Identity{InstanceID: previous.InstanceID})
		return errors.Join(err, rollbackErr)
	}
	if err := s.persistIdentity(previous, request); err != nil {
		rollbackErr := protocol.CallComponentHooks(ctx, previous.ComponentHooks, guest.LifecycleOperationIdentity, guest.Identity{InstanceID: previous.InstanceID})
		return errors.Join(err, rollbackErr)
	}
	s.sessionMu.Lock()
	clear(s.guestPrivateKey)
	s.guestPublicKey = nextGuestPublicKey
	s.guestPrivateKey = nextGuestPrivateKey
	clear(s.guestSessions)
	guestKeyInstalled = true
	s.sessionMu.Unlock()
	return nil
}

func (s *Server) resumeComponents(ctx context.Context) error {
	return protocol.CallComponentHooks(ctx, s.config.Snapshot().ComponentHooks, guest.LifecycleOperationResume, nil)
}

func (s *Server) persistIdentity(previous guestconfig.Config, request protocol.RestoredIdentity) error {
	if err := advanceWorkloadGenerationReceipt(
		s.secretPaths.started,
		previous.DeferredWorkload,
		previous.GenerationID,
		request.GenerationID,
	); err != nil {
		return err
	}
	rollbackCredentials, err := guestsystem.ReplaceServiceCredentials(
		s.credentialRoot,
		previous.GuestServiceTokens,
		request.GuestServiceTokens,
	)
	if err != nil {
		return fmt.Errorf("replace guest service credentials: %w", err)
	}
	if err := s.config.Update(func(cfg *guestconfig.Config) error {
		cfg.InstanceID = request.InstanceID
		cfg.GenerationID = request.GenerationID
		cfg.GuestServiceTokens = maps.Clone(request.GuestServiceTokens)
		cfg.ControlAuthToken = request.AuthToken
		return nil
	}); err != nil {
		return errors.Join(
			fmt.Errorf("persist guest identity: %w", err),
			rollbackCredentials(),
		)
	}
	return nil
}

func advanceWorkloadGenerationReceipt(path string, deferred bool, previousGeneration, nextGeneration string) error {
	receipt, err := os.ReadFile(path)
	if err != nil {
		if deferred && errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("read workload start receipt before identity rotation: %w", err)
	}
	previousMatches := subtle.ConstantTimeCompare(receipt, []byte(previousGeneration)) == 1
	nextMatches := subtle.ConstantTimeCompare(receipt, []byte(nextGeneration)) == 1
	if !previousMatches && !nextMatches {
		return fmt.Errorf("workload start receipt does not match the current or requested generation")
	}
	if nextMatches {
		return nil
	}
	if err := fileio.WriteAtomic(path, []byte(nextGeneration), fileio.PrivateFile); err != nil {
		return fmt.Errorf("advance workload start receipt: %w", err)
	}
	if err := fileio.SyncPaths(path); err != nil {
		return fmt.Errorf("advance workload start receipt: %w", err)
	}
	return nil
}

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
	"errors"
	"fmt"
	"net/http"
	"slices"
	"sync"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/microvm-go/internal/guest/control/guestsystem"
	"github.com/snapflowio/microvm-go/internal/guest/control/protocol"
)

const (
	VolumeFreezeLease           = 30 * time.Second
	VolumeFreezeLapsedCode      = "VOLUME_FREEZE_LAPSED"
	volumeFreezeLeaseTick       = time.Second
	maxVolumeFreezeRequestBytes = 16 * 1024
)

type frozenVolume struct {
	path     string
	quiescer guestsystem.FilesystemQuiescer
}

type volumeFreeze struct {
	mu         sync.Mutex
	frozen     []frozenVolume
	generation uint64
	leaseAge   time.Duration
	stopLease  chan struct{}
	lapsed     bool
}

func (s *Server) freezeVolumes(c *echo.Context) error {
	request := protocol.FreezeVolumesRequest{}
	if err := decodeBoundedJSON(c, &request, maxVolumeFreezeRequestBytes); err != nil {
		return writeProblem(c, http.StatusBadRequest, "VOLUME_FREEZE_INVALID", "Volume freeze request is invalid", false, nil)
	}
	if err := request.Validate(); err != nil {
		return writeProblem(c, http.StatusBadRequest, "VOLUME_FREEZE_INVALID", "Volume freeze request is invalid", false, nil)
	}
	s.volumes.mu.Lock()
	defer s.volumes.mu.Unlock()
	if s.volumesFrozenLocked(request.MountPaths) {
		s.volumes.leaseAge = 0
		return writeReceipt(c, "frozen", request)
	}
	if err := s.thawVolumesLocked(); err != nil {
		return internalError(fmt.Errorf("thaw previously frozen volumes: %w", err))
	}
	s.volumes.lapsed = false
	s.armVolumeLeaseLocked()
	for _, path := range request.MountPaths {
		quiescer := s.system.Quiescer(s.volumeMountSource(path))
		if err := quiescer.Freeze(); err != nil {
			return internalError(errors.Join(fmt.Errorf("freeze volume %s: %w", path, err), s.thawVolumesLocked()))
		}
		s.volumes.frozen = append(s.volumes.frozen, frozenVolume{path: path, quiescer: quiescer})
	}
	s.volumes.leaseAge = 0
	if err := writeReceipt(c, "frozen", request); err != nil {
		return errors.Join(err, s.thawVolumesLocked())
	}
	return nil
}

func (s *Server) renewVolumeFreeze(c *echo.Context) error {
	s.volumes.mu.Lock()
	defer s.volumes.mu.Unlock()
	if s.volumes.lapsed || len(s.volumes.frozen) == 0 {
		return writeVolumeFreezeLapsed(c)
	}
	s.volumes.leaseAge = 0
	return writeReceipt(c, "renewed", nil)
}

func (s *Server) thawVolumes(c *echo.Context) error {
	s.volumes.mu.Lock()
	defer s.volumes.mu.Unlock()
	thawErr := s.thawVolumesLocked()
	lapsed := s.volumes.lapsed
	s.volumes.lapsed = false
	if thawErr != nil {
		return internalError(fmt.Errorf("thaw volumes: %w", thawErr))
	}
	if lapsed {
		return writeVolumeFreezeLapsed(c)
	}
	return writeReceipt(c, "thawed", nil)
}

func writeVolumeFreezeLapsed(c *echo.Context) error {
	return writeProblem(c, http.StatusConflict, VolumeFreezeLapsedCode, "Volume freeze lease lapsed before the machine thawed it", false, nil)
}

func (s *Server) armVolumeLeaseLocked() {
	s.stopVolumeLeaseLocked()
	s.volumes.generation++
	s.volumes.leaseAge = 0
	stop := make(chan struct{})
	s.volumes.stopLease = stop
	go s.watchVolumeLease(s.volumes.generation, stop)
}

func (s *Server) stopVolumeLeaseLocked() {
	if s.volumes.stopLease != nil {
		close(s.volumes.stopLease)
		s.volumes.stopLease = nil
	}
}

func (s *Server) watchVolumeLease(generation uint64, stop <-chan struct{}) {
	ticker := time.NewTicker(volumeFreezeLeaseTick)
	defer ticker.Stop()
	for {
		select {
		case <-stop:
			return
		case <-ticker.C:
		}
		if s.ageVolumeLease(generation) {
			return
		}
	}
}

func (s *Server) ageVolumeLease(generation uint64) bool {
	s.volumes.mu.Lock()
	defer s.volumes.mu.Unlock()
	if generation != s.volumes.generation {
		return true
	}
	s.volumes.leaseAge += volumeFreezeLeaseTick
	if s.volumes.leaseAge < VolumeFreezeLease {
		return false
	}
	s.volumes.lapsed = true
	err := s.thawVolumesLocked()
	s.logger.Warn("guest volume freeze lease lapsed; thawed the volumes the machine stopped renewing", "error", err)
	return len(s.volumes.frozen) == 0
}

func (s *Server) volumesFrozenLocked(mountPaths []string) bool {
	return !s.volumes.lapsed && slices.EqualFunc(s.volumes.frozen, mountPaths, func(volume frozenVolume, path string) bool {
		return volume.path == path
	})
}

func (s *Server) thawVolumesLocked() error {
	var remaining []frozenVolume
	var thawErrors []error
	for _, volume := range s.volumes.frozen {
		err := volume.quiescer.Thaw()
		switch {
		case errors.Is(err, guestsystem.ErrThawedElsewhere):
			s.volumes.lapsed = true
			s.logger.Warn("guest volume was thawed outside the agent; the freeze did not hold", "mount_path", volume.path, "error", err)
		case err != nil:
			remaining = append(remaining, volume)
			thawErrors = append(thawErrors, err)
		}
	}
	s.volumes.frozen = remaining
	if len(remaining) == 0 {
		s.stopVolumeLeaseLocked()
	}
	return errors.Join(thawErrors...)
}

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

package gvisor

import (
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/fsfreeze"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	processDirectory = "/proc"
	processRoot      = "root"
)

var _ vmm.DiskFreezer = Backend{}

type diskFreeze struct {
	lease  time.Duration
	logger *slog.Logger

	mu       sync.Mutex
	timer    *time.Timer
	frozen   []*os.File
	lapsed   bool
	released bool
}

var _ vmm.DiskFreeze = (*diskFreeze)(nil)

func (b Backend) FreezeDisks(process vmm.Process, serials []string, lease time.Duration) (vmm.DiskFreeze, error) {
	freeze := newDiskFreeze(lease, b.config.Logger)
	for _, serial := range serials {
		if err := freeze.hold(process, serial); err != nil {
			return nil, errors.Join(fmt.Errorf("freeze the %s disk: %w", serial, err), freeze.Thaw())
		}
	}
	return freeze, nil
}

func newDiskFreeze(lease time.Duration, logger *slog.Logger) *diskFreeze {
	freeze := &diskFreeze{lease: lease, logger: logger}
	freeze.mu.Lock()
	defer freeze.mu.Unlock()
	freeze.timer = time.AfterFunc(lease, freeze.expire)
	return freeze
}

func (freeze *diskFreeze) hold(process vmm.Process, serial string) error {
	disk, err := openDisk(process, serial)
	if err != nil {
		return err
	}
	if err := fsfreeze.Freeze(disk); err != nil {
		return errors.Join(err, disk.Close())
	}
	freeze.mu.Lock()
	defer freeze.mu.Unlock()
	freeze.frozen = append(freeze.frozen, disk)
	if freeze.lapsed {
		return vmm.ErrFreezeLapsed
	}
	return nil
}

func (freeze *diskFreeze) Renew() error {
	freeze.mu.Lock()
	defer freeze.mu.Unlock()
	if freeze.lapsed {
		return vmm.ErrFreezeLapsed
	}
	freeze.timer.Reset(freeze.lease)
	return nil
}

func (freeze *diskFreeze) Thaw() error {
	freeze.mu.Lock()
	defer freeze.mu.Unlock()
	freeze.released = true
	freeze.timer.Stop()
	err := freeze.thawLocked()
	if freeze.lapsed {
		return errors.Join(vmm.ErrFreezeLapsed, err)
	}
	return err
}

func (freeze *diskFreeze) expire() {
	freeze.mu.Lock()
	defer freeze.mu.Unlock()
	if freeze.released && len(freeze.frozen) == 0 {
		return
	}
	freeze.lapsed = true
	if err := freeze.thawLocked(); err != nil {
		freeze.logger.Error("could not thaw the disks of a sandbox after their freeze lapsed; trying again", "error", err)
	}
}

func (freeze *diskFreeze) thawLocked() error {
	var held []*os.File
	var failures []error
	for _, disk := range freeze.frozen {
		err := fsfreeze.Thaw(disk)
		if errors.Is(err, fsfreeze.ErrNotFrozen) {
			freeze.lapsed = true
			err = nil
		}
		if err != nil {
			held = append(held, disk)
			failures = append(failures, err)
			continue
		}
		if err := disk.Close(); err != nil {
			failures = append(failures, fmt.Errorf("close the thawed disk: %w", err))
		}
	}
	freeze.frozen = held
	if len(held) > 0 {
		freeze.timer.Reset(freeze.lease)
	}
	return errors.Join(failures...)
}

func (b Backend) ThawDisks(process vmm.Process, serials []string) error {
	var failures []error
	for _, serial := range serials {
		if err := thawDisk(process, serial); err != nil {
			failures = append(failures, fmt.Errorf("thaw the %s disk: %w", serial, err))
		}
	}
	return errors.Join(failures...)
}

func thawDisk(process vmm.Process, serial string) error {
	disk, err := openDisk(process, serial)
	if err != nil {
		return err
	}
	err = fsfreeze.Thaw(disk)
	if errors.Is(err, fsfreeze.ErrNotFrozen) {
		err = nil
	}
	return errors.Join(err, disk.Close())
}

func openDisk(process vmm.Process, serial string) (_ *os.File, returnErr error) {
	root, err := os.OpenRoot(filepath.Join(processDirectory, strconv.Itoa(process.PID), processRoot))
	if err != nil {
		return nil, fmt.Errorf("open the sandbox root: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, root.Close()) }()
	disk, err := root.Open(filepath.Join(strings.TrimPrefix(disksDirectory, "/"), serial))
	if err != nil {
		return nil, fmt.Errorf("open the mounted disk: %w", err)
	}
	return disk, nil
}

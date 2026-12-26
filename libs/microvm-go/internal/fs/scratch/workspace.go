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

package scratch

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sync"

	"github.com/google/uuid"

	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

type Config struct {
	Paths       datadir.Layout
	Admission   *admission.Controller
	ReclaimDisk admission.ReclaimFunc
}

type Store struct {
	root      string
	admission *admission.Controller
	reclaim   admission.ReclaimFunc
}

func NewStore(config Config) *Store {
	return &Store{root: config.Paths.SystemBuildsDir(), admission: config.Admission, reclaim: config.ReclaimDisk}
}

func Files(paths datadir.Layout) ([]string, error) {
	var files []string
	err := filepath.WalkDir(paths.SystemBuildsDir(), func(path string, entry fs.DirEntry, walkErr error) error {
		if errors.Is(walkErr, fs.ErrNotExist) {
			return nil
		}
		if walkErr != nil {
			return walkErr
		}
		if entry.Type().IsRegular() {
			files = append(files, path)
		}
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list scratch files: %w", err)
	}
	return files, nil
}

type Workspace struct {
	store       *Store
	path        string
	id          string
	mu          sync.Mutex
	reservation *admission.Reservation
	reservedGiB int64
	claimed     int64
}

func (s *Store) Open(ctx context.Context, owner string, reservedBytes int64) (*Workspace, error) {
	name := owner + "-" + uuid.NewString()
	workspace := &Workspace{store: s, path: filepath.Join(s.root, name), id: admission.ScratchID(name)}
	if err := workspace.cover(ctx, reservedBytes, s.reserve); err != nil {
		return nil, fmt.Errorf("reserve disk for the %s workspace: %w", owner, err)
	}
	if err := workspace.create(); err != nil {
		workspace.reservation.Finish()
		return nil, err
	}
	return workspace, nil
}

func (s *Store) reserve(ctx context.Context, id string, target admission.Resources) (*admission.Reservation, error) {
	return s.admission.Reserve(ctx, id, target)
}

func (w *Workspace) create() error {
	if err := os.MkdirAll(w.store.root, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create the scratch directory: %w", err)
	}
	if err := os.Mkdir(w.path, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create a scratch workspace: %w", err)
	}
	return nil
}

func (w *Workspace) Path() string { return w.path }

func (w *Workspace) Claim(ctx context.Context, bytes int64) error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if err := w.cover(ctx, w.claimed+bytes, w.store.admission.ReserveAvailable); err != nil {
		return fmt.Errorf("claim scratch disk: %w", err)
	}
	w.claimed += bytes
	return nil
}

func (w *Workspace) Refund(bytes int64) {
	w.mu.Lock()
	defer w.mu.Unlock()
	w.claimed -= bytes
}

func (w *Workspace) cover(
	ctx context.Context,
	bytes int64,
	reserve func(ctx context.Context, id string, target admission.Resources) (*admission.Reservation, error),
) error {
	wantedGiB := admission.DiskGiB(bytes)
	if wantedGiB <= w.reservedGiB {
		return nil
	}
	w.store.reclaim(ctx, wantedGiB-w.reservedGiB)
	reservation, err := reserve(ctx, w.id, admission.Resources{DiskGiB: wantedGiB})
	if err != nil {
		return err
	}
	w.reservation, w.reservedGiB = reservation, wantedGiB
	return nil
}

func (w *Workspace) Settle() error {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.reservation == nil {
		return nil
	}
	err := w.store.admission.SampleDisk()
	w.reservation.Finish()
	w.reservation, w.reservedGiB, w.claimed = nil, 0, 0
	if err != nil {
		return fmt.Errorf("measure the disk that replaced a scratch reservation: %w", err)
	}
	return nil
}

func (w *Workspace) Close() error {
	err := fileio.RemoveAll(w.path, "scratch workspace")
	w.mu.Lock()
	defer w.mu.Unlock()
	w.reservation.Finish()
	w.store.admission.RequestSample()
	return err
}

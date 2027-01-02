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

package volumes

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/docker/go-units"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
	"golang.org/x/sync/singleflight"
)

const (
	maxVolumeSizeGiB    = (1<<63 - 1) / units.GiB
	volumeDirectoryMode = 0o700
)

type ReserveFunc func(ctx context.Context, id string, resources admission.Resources) (*admission.Reservation, error)

type Config struct {
	Paths          datadir.Layout
	Filesystems    blockstore.Filesystems
	Admission      *admission.Controller
	ReserveDisk    ReserveFunc
	ReclaimDisk    admission.ReclaimFunc
	Hold           Holder
	Transfers      transfer.Policy
	CloneAvailable bool
	Features       microvm.Features
	Logger         *slog.Logger
}

type Manager struct {
	paths            datadir.Layout
	logger           *slog.Logger
	store            *blockstore.Store
	filesystems      blockstore.Filesystems
	admission        *admission.Controller
	reserveDisk      ReserveFunc
	reclaimDisk      admission.ReclaimFunc
	hold             Holder
	transfers        transfer.Policy
	cloneAvailable   bool
	features         microvm.Features
	overlayTemplates singleflight.Group
	recordsMu        sync.RWMutex
	locksMu          sync.Mutex
	locks            map[string]*volumeLock
}

func NewManager(config Config) *Manager {
	return &Manager{
		paths: config.Paths, store: blockstore.New(config.Paths, config.Filesystems), filesystems: config.Filesystems,
		admission: config.Admission, reserveDisk: config.ReserveDisk, reclaimDisk: config.ReclaimDisk, hold: config.Hold,
		transfers: config.Transfers, cloneAvailable: config.CloneAvailable, features: config.Features,
		logger: config.Logger,
		locks:  make(map[string]*volumeLock),
	}
}

func (m *Manager) ensure(ctx context.Context, request microvm.EnsureVolumeRequest) (result Volume, returnErr error) {
	if err := ctx.Err(); err != nil {
		return Volume{}, err
	}
	if err := normalizeEnsureRequest(&request); err != nil {
		return Volume{}, err
	}

	lock := m.lock(request.ID)
	lock.Lock()
	defer lock.Unlock()
	existing, err := m.load(request.ID)
	if err == nil {
		if existing.SizeGiB < request.SizeGiB || existing.Filesystem != request.Filesystem {
			return Volume{}, fmt.Errorf("%w: volume specification differs from existing volume", ErrAlreadyExists)
		}
		return existing, nil
	}
	if !errors.Is(err, microvm.ErrNotFound) {
		return Volume{}, err
	}

	if err := os.MkdirAll(m.paths.VolumeDir(request.ID), volumeDirectoryMode); err != nil {
		return Volume{}, fmt.Errorf("create volume directory: %w", err)
	}
	committed := false
	defer func() {
		if !committed {
			returnErr = errors.Join(returnErr, m.removeDirectory(request.ID))
		}
	}()
	volume, err := m.provision(ctx, request)
	if err != nil {
		return Volume{}, err
	}
	committed = true
	return volume, nil
}

func normalizeEnsureRequest(request *microvm.EnsureVolumeRequest) error {
	if err := validateVolumeID(request.ID); err != nil {
		return err
	}
	if request.SizeGiB <= 0 || request.SizeGiB > maxVolumeSizeGiB {
		return fmt.Errorf("volume size must be between 1 and %d GiB", maxVolumeSizeGiB)
	}
	if request.Filesystem == "" {
		request.Filesystem = FilesystemExt4
	}
	if request.Filesystem != FilesystemExt4 {
		return fmt.Errorf("unsupported volume filesystem %q", request.Filesystem)
	}
	return nil
}

func (m *Manager) provision(ctx context.Context, request microvm.EnsureVolumeRequest) (Volume, error) {
	if err := m.store.Ensure(ctx, request); err != nil {
		return Volume{}, fmt.Errorf("provision %s volume: %w", m.store.Kind(), err)
	}
	now := time.Now().UTC()
	volume := Volume{
		ID: request.ID, SizeGiB: request.SizeGiB,
		Filesystem: request.Filesystem, CreatedAt: now, UpdatedAt: now,
	}
	if err := m.save(volume); err != nil {
		return Volume{}, err
	}
	return volume, nil
}

func (m *Manager) attach(ctx context.Context, volumeID string, request attachRequest) (MountedVolume, error) {
	if err := ctx.Err(); err != nil {
		return MountedVolume{}, err
	}
	if err := validateAttachRequest(request); err != nil {
		return MountedVolume{}, err
	}

	lock := m.lock(volumeID)
	lock.Lock()
	defer lock.Unlock()
	volume, err := m.load(volumeID)
	if err != nil {
		return MountedVolume{}, err
	}
	if request.Generation < volume.Generation {
		return MountedVolume{}, fmt.Errorf("%w: generation %d is older than %d", ErrFenceRejected, request.Generation, volume.Generation)
	}
	if volume.Attachment != nil {
		return m.reattach(ctx, volume, request)
	}
	if request.Generation == volume.Generation && volume.Generation != 0 && request.FencingToken != volume.FencingToken {
		return MountedVolume{}, fmt.Errorf("%w: generation %d requires the previously issued token", ErrFenceRejected, request.Generation)
	}
	attachment := &Attachment{
		InstanceID: request.InstanceID, MountPath: request.MountPath, Subpath: request.Subpath,
		ReadOnly: request.ReadOnly, Generation: request.Generation,
		FencingToken: request.FencingToken, AttachedAt: time.Now().UTC(),
	}
	diskPath, err := m.store.Attach(ctx, volumeID)
	if err != nil {
		return MountedVolume{}, fmt.Errorf("attach %s volume device: %w", m.store.Kind(), err)
	}
	if err := m.filesystems.EnsureJournal(ctx, diskPath); err != nil {
		m.logger.WarnContext(ctx, "could not add a journal to the detached volume filesystem", "volume_id", volumeID, "error", err)
	}
	volume.Generation = request.Generation
	volume.FencingToken = request.FencingToken
	volume.Attachment = attachment
	volume.UpdatedAt = time.Now().UTC()
	if err := m.save(volume); err != nil {
		return MountedVolume{}, errors.Join(err, m.store.Detach(ctx, volumeID, diskPath))
	}
	return m.mounted(volume, *attachment, diskPath), nil
}

func validateAttachRequest(request attachRequest) error {
	if strings.TrimSpace(request.InstanceID) == "" || strings.TrimSpace(request.FencingToken) == "" {
		return errors.New("instance id and fencing token are required")
	}
	if _, err := uuid.Parse(request.FencingToken); err != nil {
		return fmt.Errorf("invalid fencing token: %w", err)
	}
	if request.Generation == 0 {
		return errors.New("volume generation must be positive")
	}
	if err := validateMountPath(request.MountPath); err != nil {
		return err
	}
	return validateSubpath(request.Subpath)
}

func (m *Manager) reattach(ctx context.Context, volume Volume, request attachRequest) (MountedVolume, error) {
	current := volume.Attachment
	if current.InstanceID != request.InstanceID || current.Generation != request.Generation || current.FencingToken != request.FencingToken {
		return MountedVolume{}, fmt.Errorf("%w: attached to instance %s", ErrInUse, current.InstanceID)
	}
	diskPath, err := m.store.Attach(ctx, volume.ID)
	if err != nil {
		return MountedVolume{}, err
	}
	return m.mounted(volume, *current, diskPath), nil
}

func (m *Manager) detach(ctx context.Context, volumeID, instanceID, fencingToken string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	lock := m.lock(volumeID)
	lock.Lock()
	defer lock.Unlock()
	volume, err := m.load(volumeID)
	if err != nil {
		return err
	}
	if volume.Attachment == nil || volume.Attachment.InstanceID != instanceID {
		return nil
	}
	if volume.Attachment.FencingToken != fencingToken {
		return fmt.Errorf("%w: attachment identity does not match", ErrFenceRejected)
	}
	diskPath, err := m.store.Attach(ctx, volumeID)
	if err != nil {
		return fmt.Errorf("resolve %s volume device for detach: %w", m.store.Kind(), err)
	}
	if err := m.store.Detach(ctx, volumeID, diskPath); err != nil {
		return fmt.Errorf("detach %s volume device: %w", m.store.Kind(), err)
	}
	volume.Attachment = nil
	volume.UpdatedAt = time.Now().UTC()
	return m.save(volume)
}

func (m *Manager) delete(ctx context.Context, volumeID string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	lock := m.lock(volumeID)
	lock.Lock()
	defer lock.Unlock()
	volume, err := m.load(volumeID)
	if err != nil {
		return err
	}
	if volume.Attachment != nil {
		return ErrInUse
	}
	if err := m.store.Delete(ctx, volumeID); err != nil {
		return fmt.Errorf("delete %s volume data: %w", m.store.Kind(), err)
	}
	if err := m.removeDirectory(volumeID); err != nil {
		return fmt.Errorf("delete volume: %w", err)
	}
	return nil
}

func (m *Manager) resize(ctx context.Context, volumeID string, targetSizeGiB int64) (Volume, error) {
	if err := ctx.Err(); err != nil {
		return Volume{}, err
	}
	if targetSizeGiB <= 0 || targetSizeGiB > maxVolumeSizeGiB {
		return Volume{}, fmt.Errorf("volume size must be between 1 and %d GiB", maxVolumeSizeGiB)
	}
	lock := m.lock(volumeID)
	lock.Lock()
	defer lock.Unlock()
	volume, err := m.load(volumeID)
	if err != nil {
		return Volume{}, err
	}
	if volume.Attachment != nil {
		return Volume{}, ErrInUse
	}
	if targetSizeGiB < volume.SizeGiB {
		return Volume{}, fmt.Errorf("volume cannot shrink from %d to %d GiB", volume.SizeGiB, targetSizeGiB)
	}
	if targetSizeGiB == volume.SizeGiB {
		return volume, nil
	}
	if err := m.store.Resize(ctx, volumeID, targetSizeGiB*units.GiB); err != nil {
		return Volume{}, fmt.Errorf("resize %s volume: %w", m.store.Kind(), err)
	}
	volume.SizeGiB = targetSizeGiB
	volume.UpdatedAt = time.Now().UTC()
	if err := m.save(volume); err != nil {
		return Volume{}, fmt.Errorf("save resized volume metadata: %w", err)
	}
	return volume, nil
}

func (m *Manager) get(ctx context.Context, volumeID string) (Volume, error) {
	if err := ctx.Err(); err != nil {
		return Volume{}, err
	}
	return m.load(volumeID)
}

type storedVolumes struct {
	volumes    []Volume
	unreadable map[string]error
}

func (m *Manager) List(ctx context.Context) ([]Volume, error) {
	stored, err := m.readAll(ctx)
	if err != nil {
		return nil, err
	}
	m.warnUnreadable(ctx, stored)
	return stored.volumes, nil
}

func (m *Manager) readAll(ctx context.Context) (storedVolumes, error) {
	ids, err := directoryIDs(m.paths)
	if err != nil {
		return storedVolumes{}, err
	}
	stored := storedVolumes{volumes: make([]Volume, 0, len(ids)), unreadable: make(map[string]error)}
	for _, id := range ids {
		volume, err := m.get(ctx, id)
		switch {
		case ctx.Err() != nil:
			return storedVolumes{}, ctx.Err()
		case err == nil:
			stored.volumes = append(stored.volumes, volume)
		case !errors.Is(err, microvm.ErrNotFound):
			stored.unreadable[id] = err
		}
	}
	return stored, nil
}

func (m *Manager) warnUnreadable(ctx context.Context, stored storedVolumes) {
	for volumeID, err := range stored.unreadable {
		m.logger.WarnContext(ctx, "volume record cannot be read; instances that use it do not start", "volume_id", volumeID, "error", err)
	}
}

func (m *Manager) lock(id string) *volumeLock {
	m.locksMu.Lock()
	defer m.locksMu.Unlock()
	lock, found := m.locks[id]
	if !found {
		lock = &volumeLock{}
		m.locks[id] = lock
	}
	return lock
}

func (m *Manager) mounted(volume Volume, attachment Attachment, diskPath string) MountedVolume {
	return MountedVolume{
		VolumeID: volume.ID, DiskPath: diskPath,
		MountPath: attachment.MountPath, Subpath: attachment.Subpath, ReadOnly: attachment.ReadOnly,
		Generation: attachment.Generation, FencingToken: attachment.FencingToken,
	}
}

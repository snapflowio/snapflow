// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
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
	"os"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go"

	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/filecopy"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	localBlockStoreKind  = "local"
	restoreStagingSuffix = ".restore"
)

type localBlockStore struct {
	paths       datadir.Layout
	filesystems Filesystems
}

func newLocalBlockStore(paths datadir.Layout, filesystems Filesystems) *localBlockStore {
	return &localBlockStore{paths: paths, filesystems: filesystems}
}

func (store *localBlockStore) Kind() string { return localBlockStoreKind }

func (store *localBlockStore) Ensure(ctx context.Context, request microvm.EnsureVolumeRequest) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	diskPath := store.paths.VolumeData(request.ID)
	expectedBytes := request.SizeGiB * units.GiB
	currentBytes, err := imageBytes(diskPath)
	if err == nil {
		if currentBytes != expectedBytes {
			return fmt.Errorf("local volume size is %d bytes, expected %d", currentBytes, expectedBytes)
		}
		return nil
	}
	if !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("inspect local volume: %w", err)
	}
	if err := ext4.Create(ctx, diskPath, expectedBytes, func(staging string) error {
		return preallocate(staging, expectedBytes)
	}); err != nil {
		return fmt.Errorf("create volume filesystem: %w", err)
	}
	return nil
}

func (store *localBlockStore) Attach(ctx context.Context, volumeID string) (string, error) {
	if err := ctx.Err(); err != nil {
		return "", err
	}
	path := store.paths.VolumeData(volumeID)
	if _, err := os.Stat(path); err != nil {
		return "", fmt.Errorf("inspect local volume for attachment: %w", err)
	}
	return path, nil
}

func (store *localBlockStore) Detach(_ context.Context, _, diskPath string) error {
	if err := releaseImage(diskPath); err != nil {
		return fmt.Errorf("sync detached local volume: %w", err)
	}
	return nil
}

func (store *localBlockStore) Delete(ctx context.Context, volumeID string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	current := store.paths.VolumeData(volumeID)
	return errors.Join(fileio.Remove(current, "local volume data"), removeInterruptedStaging(current))
}

func removeInterruptedStaging(current string) error {
	return errors.Join(
		fileio.Remove(restoreStaging(current), "interrupted local volume restore"),
		fileio.Remove(ext4.MaintenanceStaging(current), "interrupted local volume maintenance"),
	)
}

func (store *localBlockStore) Snapshot(ctx context.Context, volumeID, destination string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	if err := filecopy.File(ctx, store.paths.VolumeData(volumeID), destination); err != nil {
		return fmt.Errorf("snapshot local volume %s: %w", volumeID, err)
	}
	return nil
}

func (store *localBlockStore) Restore(ctx context.Context, volumeID, source string, expectedBytes int64) (returnErr error) {
	if err := ctx.Err(); err != nil {
		return err
	}
	info, err := os.Stat(source)
	if err != nil {
		return fmt.Errorf("stat restored local volume: %w", err)
	}
	if info.Size() != expectedBytes {
		return fmt.Errorf("restored local volume has size %d, expected %d", info.Size(), expectedBytes)
	}
	current := store.paths.VolumeData(volumeID)
	staging := restoreStaging(current)
	if err := fileio.Remove(staging, "interrupted local volume restore"); err != nil {
		return err
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Remove(staging, "replaced local volume image"))
	}()
	if err := moveFile(ctx, source, staging); err != nil {
		return fmt.Errorf("stage restored local volume: %w", err)
	}
	if err := fileio.SyncPaths(staging); err != nil {
		return fmt.Errorf("sync staged restored local volume: %w", err)
	}
	if err := swapIntoPlace(staging, current); err != nil {
		return fmt.Errorf("commit restored local volume: %w", err)
	}
	if err := fileio.SyncPaths(current); err != nil {
		return fmt.Errorf("sync restored local volume: %w", err)
	}
	return nil
}

func (store *localBlockStore) Preallocate(volumeID string, sizeBytes int64) error {
	return preallocate(store.paths.VolumeData(volumeID), sizeBytes)
}

func moveFile(ctx context.Context, source, destination string) error {
	err := os.Rename(source, destination)
	if !errors.Is(err, errCrossDevice) {
		return err
	}
	if err := filecopy.File(ctx, source, destination); err != nil {
		return err
	}
	return fileio.Remove(source, "restored local volume source")
}

func (store *localBlockStore) Resize(ctx context.Context, volumeID string, targetBytes int64) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	path := store.paths.VolumeData(volumeID)
	currentBytes, err := imageBytes(path)
	if err != nil {
		return fmt.Errorf("inspect local volume before resize: %w", err)
	}
	if targetBytes < currentBytes {
		return fmt.Errorf("local volume cannot shrink from %d to %d bytes", currentBytes, targetBytes)
	}
	if err := store.filesystems.grow(ctx, path, targetBytes, func(staging string) error {
		return preallocate(staging, targetBytes)
	}); err != nil {
		return fmt.Errorf("grow volume filesystem: %w", err)
	}
	return nil
}

func restoreStaging(current string) string {
	return current + restoreStagingSuffix
}

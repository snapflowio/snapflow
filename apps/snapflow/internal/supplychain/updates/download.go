// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package updates

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/common-go/pkg/processlock"
)

const downloadLockSuffix = ".download.lock"

type Download struct {
	Path string
	lock *processlock.Lock
}

func (download Download) Close() error {
	var removeErr error
	if download.Path != "" {
		if err := os.Remove(download.Path); err != nil && !errors.Is(err, os.ErrNotExist) {
			removeErr = fmt.Errorf("remove verified Snapflow release download: %w", err)
		}
	}
	if download.lock == nil {
		return removeErr
	}
	if err := download.lock.Close(); err != nil {
		return errors.Join(removeErr, fmt.Errorf("release the Snapflow download lock: %w", err))
	}
	return removeErr
}

func (client *Client) LockDownloads(product Product) (*processlock.Lock, error) {
	lock, err := processlock.Acquire(client.downloads, string(product)+downloadLockSuffix)
	if errors.Is(err, processlock.ErrHeld) {
		return nil, fmt.Errorf("another Snapflow %s update is downloading or applying a release: %w", product, err)
	}
	if err != nil {
		return nil, fmt.Errorf("lock the Snapflow %s downloads: %w", product, err)
	}
	if err := removeInterruptedDownloads(client.downloads, product.downloadPattern()); err != nil {
		return nil, errors.Join(err, lock.Close())
	}
	return lock, nil
}

func removeInterruptedDownloads(directory, pattern string) error {
	interrupted, err := filepath.Glob(filepath.Join(directory, pattern))
	if err != nil {
		return fmt.Errorf("list interrupted Snapflow downloads: %w", err)
	}
	for _, path := range interrupted {
		if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
			return fmt.Errorf("remove interrupted Snapflow download %s: %w", path, err)
		}
	}
	return nil
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package state

import (
	"fmt"
	"path/filepath"

	"github.com/gofrs/flock"
)

const pinFileMode = 0o600

func withPinLock(stateDirectory, lockFilename, subject string, update func() error) (err error) {
	lock := flock.New(filepath.Join(stateDirectory, lockFilename))
	if err := lock.Lock(); err != nil {
		return fmt.Errorf("lock the pinned %s: %w", subject, err)
	}
	defer func() {
		if unlockErr := lock.Unlock(); unlockErr != nil && err == nil {
			err = fmt.Errorf("unlock the pinned %s: %w", subject, unlockErr)
		}
	}()
	return update()
}

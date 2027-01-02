// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package release

import (
	"errors"
	"os"
	"path/filepath"
)

const discardedPrefix = ".staging-discarded-"

func Discard(directory string) error {
	discarded := filepath.Join(filepath.Dir(directory), discardedPrefix+filepath.Base(directory))
	if err := os.RemoveAll(discarded); err != nil {
		return err
	}
	err := os.Rename(directory, discarded)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	return os.RemoveAll(discarded)
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package release

import (
	"fmt"
	"io/fs"
	"os"
)

func applyMode(file *os.File, mode os.FileMode) error {
	return file.Chmod(mode)
}

func verifyMode(info fs.FileInfo, expected File) error {
	if uint32(info.Mode().Perm()) != expected.Mode {
		return fmt.Errorf("the Snapflow release file %q mode %#o does not match manifest %#o", expected.Path, info.Mode().Perm(), expected.Mode)
	}
	return nil
}

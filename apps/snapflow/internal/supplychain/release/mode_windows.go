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

const writablePermissions = 0o222

func applyMode(*os.File, os.FileMode) error {
	return nil
}

func verifyMode(info fs.FileInfo, expected File) error {
	if info.Mode().Perm()&writablePermissions != 0 {
		return fmt.Errorf("the Snapflow release file %q is not read-only", expected.Path)
	}
	return nil
}

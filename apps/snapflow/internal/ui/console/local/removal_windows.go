// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"slices"

	"golang.org/x/sys/windows"
)

func sharedDirectories() []string {
	return []string{os.Getenv("ProgramFiles"), os.Getenv("ProgramData"), os.Getenv("SystemRoot")}
}

func removeInstalled(path string) error {
	err := os.RemoveAll(path)
	if err == nil {
		return nil
	}
	if !errors.Is(err, windows.ERROR_ACCESS_DENIED) && !errors.Is(err, windows.ERROR_SHARING_VIOLATION) {
		return err
	}
	return removeAfterRestart(path)
}

func removeAfterRestart(root string) error {
	var remaining []string
	err := filepath.WalkDir(root, func(path string, _ fs.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		remaining = append(remaining, path)
		return nil
	})
	if err != nil {
		return fmt.Errorf("list files in use: %w", err)
	}
	for _, path := range slices.Backward(remaining) {
		name, err := windows.UTF16PtrFromString(path)
		if err != nil {
			return fmt.Errorf("encode %q: %w", path, err)
		}
		if err := windows.MoveFileEx(name, nil, windows.MOVEFILE_DELAY_UNTIL_REBOOT); err != nil {
			return fmt.Errorf("remove %q at the next restart: %w", path, err)
		}
	}
	return nil
}

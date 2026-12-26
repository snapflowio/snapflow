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

package fileio

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
)

const rootedTemporaryPrefix = ".snapflow-atomic-"

func ReplaceIn(root *os.Root, name string, data []byte, mode os.FileMode) error {
	directory := filepath.Dir(name)
	if err := root.MkdirAll(directory, SharedDirectory); err != nil {
		return fmt.Errorf("create destination directory %s: %w", directory, err)
	}
	temporaryName := filepath.Join(directory, rootedTemporaryPrefix+filepath.Base(name))
	if err := writeReplacement(root, temporaryName, data, mode); err != nil {
		return errors.Join(fmt.Errorf("write %s: %w", name, err), removeTemporary(root, temporaryName))
	}
	if err := root.Rename(temporaryName, name); err != nil {
		return errors.Join(fmt.Errorf("replace %s: %w", name, err), removeTemporary(root, temporaryName))
	}
	return nil
}

func writeReplacement(root *os.Root, name string, data []byte, mode os.FileMode) error {
	if err := root.WriteFile(name, data, mode); err != nil {
		return err
	}
	return root.Chmod(name, mode)
}

func removeTemporary(root *os.Root, name string) error {
	if err := root.Remove(name); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}

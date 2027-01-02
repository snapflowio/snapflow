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

package fsfreeze

import (
	"errors"
	"fmt"
	"os"

	"golang.org/x/sys/unix"
)

const (
	freezeRequest uint = 0xC0045877
	thawRequest   uint = 0xC0045878
)

var ErrNotFrozen = errors.New("the filesystem is not frozen")

func Freeze(filesystem *os.File) error {
	if err := unix.IoctlSetPointerInt(int(filesystem.Fd()), freezeRequest, 0); err != nil {
		var status unix.Statfs_t
		statErr := unix.Fstatfs(int(filesystem.Fd()), &status)
		return errors.Join(fmt.Errorf("issue FIFREEZE on %s filesystem type %#x: %w", filesystem.Name(), status.Type, err), statErr)
	}
	return nil
}

func Thaw(filesystem *os.File) error {
	err := unix.IoctlSetPointerInt(int(filesystem.Fd()), thawRequest, 0)
	if errors.Is(err, unix.EINVAL) {
		return fmt.Errorf("%w: %s: %w", ErrNotFrozen, filesystem.Name(), err)
	}
	if err != nil {
		return fmt.Errorf("issue FITHAW on %s: %w", filesystem.Name(), err)
	}
	return nil
}

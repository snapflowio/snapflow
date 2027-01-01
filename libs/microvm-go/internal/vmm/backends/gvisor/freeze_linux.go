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

package gvisor

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/fsfreeze"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const (
	processDirectory = "/proc"
	processRoot      = "root"
)

var _ vmm.DiskFreezer = Backend{}

func (b Backend) FreezeDisks(process vmm.Process, serials []string) error {
	for index, serial := range serials {
		if err := withDisk(process, serial, fsfreeze.Freeze); err != nil {
			return errors.Join(fmt.Errorf("freeze the %s disk: %w", serial, err), b.ThawDisks(process, serials[:index]))
		}
	}
	return nil
}

func (b Backend) ThawDisks(process vmm.Process, serials []string) error {
	var failures []error
	for _, serial := range serials {
		if err := withDisk(process, serial, fsfreeze.Thaw); err != nil && !errors.Is(err, fsfreeze.ErrNotFrozen) {
			failures = append(failures, fmt.Errorf("thaw the %s disk: %w", serial, err))
		}
	}
	return errors.Join(failures...)
}

func withDisk(process vmm.Process, serial string, use func(*os.File) error) (returnErr error) {
	root, err := os.OpenRoot(filepath.Join(processDirectory, strconv.Itoa(process.PID), processRoot))
	if err != nil {
		return fmt.Errorf("open the sandbox root: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, root.Close()) }()
	disk, err := root.Open(filepath.Join(strings.TrimPrefix(disksDirectory, "/"), serial))
	if err != nil {
		return fmt.Errorf("open the mounted disk: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, disk.Close()) }()
	return use(disk)
}

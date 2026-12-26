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

package gpu

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

type lease struct {
	path        string
	InstanceID  string       `json:"instanceId"`
	Assignments []Assignment `json:"assignments"`
}

type unreadableLease struct {
	path       string
	instanceID string
	cause      error
}

func readLeases(paths datadir.Layout) (leases []lease, unreadable []unreadableLease, err error) {
	directory := paths.SystemGPULeasesDir()
	entries, err := os.ReadDir(directory)
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil, nil
	}
	if err != nil {
		return nil, nil, fmt.Errorf("list GPU lease journals: %w", err)
	}
	extension := filepath.Ext(paths.SystemGPULease(""))
	for _, entry := range entries {
		if entry.IsDir() || filepath.Ext(entry.Name()) != extension {
			continue
		}
		path := filepath.Join(directory, entry.Name())
		lease, err := readLease(path)
		if err != nil {
			unreadable = append(unreadable, unreadableLease{
				path: path, instanceID: strings.TrimSuffix(entry.Name(), extension), cause: err,
			})
			continue
		}
		leases = append(leases, lease)
	}
	return leases, unreadable, nil
}

func readLease(path string) (lease, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return lease{}, fmt.Errorf("read GPU lease journal %s: %w", path, err)
	}
	journal := lease{path: path}
	if err := json.Unmarshal(data, &journal); err != nil {
		return lease{}, fmt.Errorf("decode GPU lease journal %s: %w", path, err)
	}
	return journal, nil
}

func writeLease(paths datadir.Layout, instanceID string, assignments []Assignment) error {
	if err := datadir.ValidateInstanceID(instanceID); err != nil {
		return err
	}
	if err := os.MkdirAll(paths.SystemGPULeasesDir(), fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create GPU lease journal directory: %w", err)
	}
	data, err := json.Marshal(lease{InstanceID: instanceID, Assignments: assignments})
	if err != nil {
		return fmt.Errorf("encode GPU lease journal: %w", err)
	}
	path := paths.SystemGPULease(instanceID)
	if err := fileio.WriteAtomic(path, data, fileio.PrivateFile); err != nil {
		return fmt.Errorf("commit GPU lease journal: %w", err)
	}
	if err := fileio.SyncPaths(path); err != nil {
		return fmt.Errorf("commit GPU lease journal: %w", err)
	}
	return nil
}

func removeLease(path string) error {
	err := os.Remove(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	return fileio.SyncPaths(filepath.Dir(path))
}

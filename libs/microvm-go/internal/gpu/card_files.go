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
	"sync"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	cardFileSuffix       = ".json"
	pciSeparator         = ":"
	fileNamePCISeparator = "-"
)

type cardFiles[T any] struct {
	directory string
	mu        sync.Mutex
}

func (f *cardFiles[T]) path(address string) string {
	return filepath.Join(f.directory, strings.ReplaceAll(normalizePCIAddress(address), pciSeparator, fileNamePCISeparator)+cardFileSuffix)
}

func (f *cardFiles[T]) write(address string, value T) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	if err := os.MkdirAll(f.directory, fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the directory of GPU records: %w", err)
	}
	data, err := json.Marshal(value)
	if err != nil {
		return fmt.Errorf("encode the record of GPU %s: %w", address, err)
	}
	path := f.path(address)
	if err := errors.Join(fileio.WriteAtomic(path, data, fileio.PrivateFile), fileio.SyncPaths(path)); err != nil {
		return fmt.Errorf("write the record of GPU %s: %w", address, err)
	}
	return nil
}

func (f *cardFiles[T]) remove(address string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	path := f.path(address)
	return fileio.Remove(path, "GPU record "+path)
}

func (f *cardFiles[T]) list() (map[string]T, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	entries, err := os.ReadDir(f.directory)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("list the GPU records: %w", err)
	}
	records := make(map[string]T, len(entries))
	for _, entry := range entries {
		name, isRecord := strings.CutSuffix(entry.Name(), cardFileSuffix)
		if entry.IsDir() || !isRecord {
			continue
		}
		path := filepath.Join(f.directory, entry.Name())
		data, err := os.ReadFile(path)
		if err != nil {
			return nil, fmt.Errorf("read GPU record %s: %w", path, err)
		}
		var record T
		if err := json.Unmarshal(data, &record); err != nil {
			record = *new(T)
		}
		records[strings.ReplaceAll(name, fileNamePCISeparator, pciSeparator)] = record
	}
	return records, nil
}

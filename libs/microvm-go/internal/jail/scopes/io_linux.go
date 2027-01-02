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

//go:build linux

package scopes

import (
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

const (
	procIOFile            = "io"
	procIOWriteBytesField = "write_bytes"
	procIOFieldSeparator  = ":"
	int64Bits             = 64
)

func WrittenBytes(pid int) (int64, error) {
	path := filepath.Join(procRoot, strconv.Itoa(pid), procIOFile)
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, fmt.Errorf("read %s: %w", path, err)
	}
	for line := range strings.Lines(string(data)) {
		field, value, found := strings.Cut(line, procIOFieldSeparator)
		if !found || field != procIOWriteBytesField {
			continue
		}
		written, err := strconv.ParseInt(strings.TrimSpace(value), counterBase, int64Bits)
		if err != nil {
			return 0, fmt.Errorf("parse %s in %s: %w", procIOWriteBytesField, path, err)
		}
		return written, nil
	}
	return 0, fmt.Errorf("%s has no %s field", path, procIOWriteBytesField)
}

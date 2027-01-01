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

package cpio

import (
	"fmt"
	"io"
	"io/fs"
	"path"
	"strings"
)

type Writer struct {
	output io.Writer
}

func NewWriter(output io.Writer) *Writer {
	return &Writer{output: output}
}

func (w *Writer) Directory(name string, permissions fs.FileMode) error {
	return w.entry(cleanName(name), directoryType|uint32(permissions.Perm()), directoryLinks, nil)
}

func (w *Writer) File(name string, permissions fs.FileMode, data []byte) error {
	return w.entry(cleanName(name), regularFileType|uint32(permissions.Perm()), fileLinks, data)
}

func (w *Writer) Close() error {
	return w.entry(trailerName, 0, fileLinks, nil)
}

func (w *Writer) entry(name string, mode, links uint32, data []byte) error {
	terminated := append([]byte(name), 0)
	var fields [headerFields]uint32
	fields[modeField] = mode
	fields[linksField] = links
	fields[sizeField] = uint32(len(data))
	fields[nameField] = uint32(len(terminated))
	var header strings.Builder
	header.WriteString(magic)
	for _, field := range fields {
		if _, err := fmt.Fprintf(&header, "%0*x", headerFieldSize, field); err != nil {
			return err
		}
	}
	if err := w.padded([]byte(header.String()), terminated); err != nil {
		return err
	}
	return w.padded(data)
}

func (w *Writer) padded(parts ...[]byte) error {
	var length int64
	for _, part := range parts {
		if _, err := w.output.Write(part); err != nil {
			return err
		}
		length += int64(len(part))
	}
	_, err := w.output.Write(make([]byte, padding(length)))
	return err
}

func cleanName(name string) string {
	name = strings.TrimPrefix(path.Clean(name), "/")
	if name == "." {
		return ""
	}
	return name
}

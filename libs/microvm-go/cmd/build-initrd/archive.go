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

package main

import (
	"compress/gzip"
	"errors"
	"fmt"
	"io"
	"path"
	"slices"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/cpio"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
)

const initrdEntryMode = 0o755

type guestTool struct {
	Name       string
	Executable []byte
}

func writeInitrd(output io.Writer, guestInit []byte, tools []guestTool) error {
	if len(guestInit) == 0 {
		return errors.New("guest init executable is empty")
	}
	if err := validateTools(tools); err != nil {
		return err
	}
	compressed := gzip.NewWriter(output)
	if err := writeArchive(cpio.NewWriter(compressed), guestInit, tools); err != nil {
		return errors.Join(err, compressed.Close())
	}
	if err := compressed.Close(); err != nil {
		return fmt.Errorf("close initrd gzip stream: %w", err)
	}
	return nil
}

func validateTools(tools []guestTool) error {
	names := make([]string, 0, len(tools))
	for _, tool := range tools {
		if len(tool.Executable) == 0 {
			return fmt.Errorf("guest tool %s is empty", tool.Name)
		}
		names = append(names, tool.Name)
	}
	slices.Sort(names)
	required := fsmaintenance.Tools()
	slices.Sort(required)
	if !slices.Equal(names, required) {
		return fmt.Errorf("guest tools are %s; the initrd requires exactly %s", strings.Join(names, ", "), strings.Join(required, ", "))
	}
	return nil
}

func writeArchive(archive *cpio.Writer, guestInit []byte, tools []guestTool) error {
	toolsDirectory := strings.TrimPrefix(fsmaintenance.ToolsDirectory, "/")
	for _, directory := range []string{
		toolsDirectory, "dev", "dev/pts", "dev/shm", "mnt",
		"proc", "run", "sys", "tmp",
	} {
		if err := archive.Directory(directory, initrdEntryMode); err != nil {
			return fmt.Errorf("write initrd directory %s: %w", directory, err)
		}
	}
	if err := archive.File("init", initrdEntryMode, guestInit); err != nil {
		return fmt.Errorf("write initrd init: %w", err)
	}
	for _, tool := range tools {
		if err := archive.File(path.Join(toolsDirectory, tool.Name), initrdEntryMode, tool.Executable); err != nil {
			return fmt.Errorf("write initrd tool %s: %w", tool.Name, err)
		}
	}
	if err := archive.Close(); err != nil {
		return fmt.Errorf("write initrd trailer: %w", err)
	}
	return nil
}

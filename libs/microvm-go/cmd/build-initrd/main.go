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
	"bytes"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go/internal/atomicfile"
	"github.com/snapflowio/microvm-go/internal/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/initrd"
)

const (
	maximumExecutableBytes = 128 * 1024 * 1024
	initrdMode             = 0o444
	usageExitCode          = 2
)

func main() {
	flags := flag.NewFlagSet("build-initrd", flag.ContinueOnError)
	initPath := flags.String("init", "", "guest init executable")
	outputPath := flags.String("output", "", "initrd output path")
	toolsPath := flags.String("tools", "", "directory holding the static guest filesystem tools")
	if err := flags.Parse(os.Args[1:]); err != nil {
		fmt.Fprintf(os.Stderr, "build-initrd: %v\n", err)
		os.Exit(usageExitCode)
	}
	if err := build(*initPath, *outputPath, *toolsPath); err != nil {
		fmt.Fprintf(os.Stderr, "build-initrd: %v\n", err)
		os.Exit(1)
	}
}

func build(initPath, outputPath, toolsPath string) error {
	initPath = filepath.Clean(strings.TrimSpace(initPath))
	outputPath = filepath.Clean(strings.TrimSpace(outputPath))
	toolsPath = filepath.Clean(strings.TrimSpace(toolsPath))
	if initPath == "." || outputPath == "." || toolsPath == "." {
		return errors.New("--init, --tools and --output are required")
	}
	contents, err := readExecutable("guest init", initPath)
	if err != nil {
		return err
	}
	names := fsmaintenance.Tools()
	tools := make([]initrd.Tool, 0, len(names))
	for _, name := range names {
		executable, err := readExecutable("guest tool", filepath.Join(toolsPath, name))
		if err != nil {
			return err
		}
		tools = append(tools, initrd.Tool{Name: name, Executable: executable})
	}
	var archive bytes.Buffer
	if err := initrd.WriteArchive(&archive, contents, tools); err != nil {
		return err
	}
	if err := atomicfile.Replace(outputPath, archive.Bytes(), initrdMode); err != nil {
		return fmt.Errorf("publish initrd: %w", err)
	}
	return atomicfile.Commit(outputPath)
}

func readExecutable(description, path string) ([]byte, error) {
	executable, err := os.Open(path)
	if err != nil {
		return nil, fmt.Errorf("open %s %s: %w", description, path, err)
	}
	contents, readErr := io.ReadAll(io.LimitReader(executable, maximumExecutableBytes+1))
	closeErr := executable.Close()
	if err := errors.Join(readErr, closeErr); err != nil {
		return nil, fmt.Errorf("read %s %s: %w", description, path, err)
	}
	if len(contents) == 0 || len(contents) > maximumExecutableBytes {
		return nil, fmt.Errorf("%s %s has an invalid size", description, path)
	}
	return contents, nil
}

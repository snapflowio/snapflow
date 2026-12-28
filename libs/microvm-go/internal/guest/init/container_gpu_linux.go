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

package guestinit

import (
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
)

const (
	linkerDescriptorForm    = "/proc/self/fd/%d"
	linkerKeepsLinks        = "-X"
	linkerConfigurationDir  = "/etc/ld.so.conf.d"
	linkerConfigurationPath = linkerConfigurationDir + "/snapflow-gpu.conf"
	linkerTimeout           = 30 * time.Second
	glibcLoaderPath         = "/lib64/ld-linux-x86-64.so.2"
)

var errImageWithoutGlibc = errors.New("this image cannot use the GPU: NVIDIA's libraries need glibc, and the image has none; use an image based on Debian, Ubuntu or Red Hat instead of Alpine")

func openGPULinker(libraries string) (*os.File, error) {
	if libraries == "" {
		return nil, nil
	}
	linker, err := os.Open(fsmaintenance.ToolPath(fsmaintenance.Ldconfig))
	if err != nil {
		return nil, fmt.Errorf("open the library linker: %w", err)
	}
	return linker, nil
}

func linkGPULibraries(linker *os.File, libraries string) (returnErr error) {
	if linker == nil {
		return nil
	}
	defer func() { returnErr = errors.Join(returnErr, linker.Close()) }()
	if _, err := os.Lstat(glibcLoaderPath); err != nil {
		return errors.Join(errImageWithoutGlibc, err)
	}
	if err := os.MkdirAll(linkerConfigurationDir, fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create the library configuration directory: %w", err)
	}
	if err := os.WriteFile(linkerConfigurationPath, []byte(libraries+"\n"), fileio.SharedFile); err != nil {
		return fmt.Errorf("add the GPU libraries to the library configuration: %w", err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), linkerTimeout)
	defer cancel()
	command := exec.CommandContext(ctx, fmt.Sprintf(linkerDescriptorForm, linker.Fd()), linkerKeepsLinks, libraries)
	if output, err := command.CombinedOutput(); err != nil {
		return fmt.Errorf("index the GPU libraries: %w: %s", err, strings.TrimSpace(string(output)))
	}
	return nil
}

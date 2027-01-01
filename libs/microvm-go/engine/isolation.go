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
package engine

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/preflight"
)

func SelectIsolation(dataDir string, acceptsContainers bool) (microvm.Isolation, error) {
	paths := datadir.New(dataDir)
	recorded, err := recordedIsolation(paths)
	if err != nil {
		return "", err
	}
	held, err := holdsWorkloads(paths)
	if err != nil {
		return "", err
	}
	if held {
		return recorded, nil
	}
	if !acceptsContainers || preflight.CheckKVM() == nil {
		return microvm.IsolationMicroVM, nil
	}
	lacking, err := preflight.LacksNestedVirtualization()
	if err != nil {
		return "", err
	}
	if lacking {
		return microvm.IsolationGVisor, nil
	}
	return microvm.IsolationMicroVM, nil
}

func adoptIsolation(paths datadir.Layout, wanted microvm.Isolation) error {
	recorded, err := recordedIsolation(paths)
	if err != nil {
		return err
	}
	if recorded != wanted {
		if err := discardPreparedState(paths, recorded, wanted); err != nil {
			return err
		}
	}
	if err := os.MkdirAll(paths.SystemDir(), fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create the system directory: %w", err)
	}
	if err := fileio.WriteAtomic(paths.SystemIsolation(), []byte(wanted), fileio.PrivateFile); err != nil {
		return fmt.Errorf("record the isolation of this machine: %w", err)
	}
	return nil
}

func recordedIsolation(paths datadir.Layout) (microvm.Isolation, error) {
	content, err := os.ReadFile(paths.SystemIsolation())
	if errors.Is(err, fs.ErrNotExist) {
		return microvm.IsolationMicroVM, nil
	}
	if err != nil {
		return "", fmt.Errorf("read the isolation of this machine: %w", err)
	}
	recorded := microvm.Isolation(strings.TrimSpace(string(content)))
	if err := recorded.Validate(); err != nil {
		return "", fmt.Errorf("read the isolation of this machine from %s: %w", paths.SystemIsolation(), err)
	}
	return recorded, nil
}

func discardPreparedState(paths datadir.Layout, recorded, wanted microvm.Isolation) error {
	held, err := holdsWorkloads(paths)
	if err != nil {
		return err
	}
	if held {
		return fmt.Errorf("this machine holds workloads or volumes isolated by %s and cannot switch to %s", recorded, wanted)
	}
	for _, prepared := range []string{
		paths.ImagesDir(), paths.SystemBuildersDir(), paths.SystemTemplatesDir(), paths.SystemGPUDriverDir(), paths.SystemJailIdentitiesDir(),
		paths.SystemSandboxRoots(),
	} {
		if err := os.RemoveAll(prepared); err != nil {
			return fmt.Errorf("discard what %s prepared: %w", recorded, err)
		}
	}
	return nil
}

func holdsWorkloads(paths datadir.Layout) (bool, error) {
	for _, held := range []string{paths.InstancesDir(), paths.VolumesDir()} {
		entries, err := os.ReadDir(held)
		if errors.Is(err, fs.ErrNotExist) {
			continue
		}
		if err != nil {
			return false, fmt.Errorf("look for workloads: %w", err)
		}
		if len(entries) > 0 {
			return true, nil
		}
	}
	return false, nil
}

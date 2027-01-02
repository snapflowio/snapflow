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
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/vmm"
	"github.com/snapflowio/microvm-go/internal/vmm/jailed"
)

const (
	operationCheck    = "check gVisor"
	operationPause    = "pause sandbox"
	operationResume   = "resume sandbox"
	operationSnapshot = "snapshot sandbox"
	operationRestore  = "restore sandbox"
	sidecarDirectory  = "gvisor-bin"
)

type Config struct {
	Runtime       string
	Version       string
	RootDirectory string
	Logger        *slog.Logger
}

type Backend struct {
	config Config
	roots  *guestRoots
}

var _ vmm.Backend = Backend{}

func NewBackend(config Config) (Backend, error) {
	config.Runtime = filepath.Clean(strings.TrimSpace(config.Runtime))
	config.RootDirectory = filepath.Clean(strings.TrimSpace(config.RootDirectory))
	config.Version = strings.TrimSpace(config.Version)
	if !filepath.IsAbs(config.Runtime) || !filepath.IsAbs(config.RootDirectory) {
		return Backend{}, errors.New("the gVisor runtime and root directory must be absolute paths")
	}
	if config.Version == "" {
		return Backend{}, errors.New("the gVisor version is required")
	}
	if config.Logger == nil {
		return Backend{}, errors.New("a gVisor logger is required")
	}
	return Backend{config: config, roots: &guestRoots{directory: config.RootDirectory}}, nil
}

func (b Backend) Version() string {
	return b.config.Version
}

func (b Backend) Binary(ctx context.Context) (string, error) {
	if err := verifyRuntime(ctx, b.config); err != nil {
		return "", microvm.Errorf(microvm.CodeUnavailable, operationCheck, "gVisor is not available: %w", err)
	}
	return b.config.Runtime, nil
}

func (b Backend) Start(ctx context.Context, config vmm.Config) (vmm.Process, error) {
	if err := validate(config); err != nil {
		return vmm.Process{}, err
	}
	root, err := b.roots.provide(config.InitrdPath)
	if err != nil {
		return vmm.Process{}, fmt.Errorf("prepare the guest root: %w", err)
	}
	return launch(ctx, config, root)
}

func (b Backend) Restore(context.Context, vmm.Config, string) (vmm.Process, error) {
	return vmm.Process{}, unsupported(operationRestore)
}

func (b Backend) Monitor(socketPath string) vmm.Monitor {
	return newMonitor(socketPath)
}

func (b Backend) Features() microvm.Features {
	return microvm.Features{
		CPUAccounting:        true,
		ScopeCheck:           true,
		WritebackObservation: true,
		HostMountedDisks:     true,
		DiskFreeze:           true,
		MemoryKillEndsPod:    true,
		ConfinementProof:     true,
		IdentitySpan:         jail.IdentityRange,
	}
}

func (b Backend) Scope() vmm.ResourceScope {
	return jailed.Scope{WritesOutsideProcess: true}
}

func validate(config vmm.Config) error {
	if config.Logger == nil {
		return errors.New("a sandbox logger is required")
	}
	if len(config.PCIDevices) > 0 {
		return microvm.Errorf(microvm.CodeUnsupported, operationCheck, "gVisor machines cannot use a GPU")
	}
	if len(config.Networks) > 1 {
		return fmt.Errorf("a sandbox has %d networks, one is supported", len(config.Networks))
	}
	return nil
}

func unsupported(operation string) error {
	return microvm.Errorf(microvm.CodeUnsupported, operation, "this operation is not supported on machines that run containers with gVisor")
}

func sidecars(runtime string) string {
	return filepath.Join(filepath.Dir(runtime), sidecarDirectory)
}

func requireDirectory(path string) error {
	info, err := os.Stat(path)
	if err != nil {
		return err
	}
	if !info.IsDir() {
		return fmt.Errorf("%s is not a directory", path)
	}
	return nil
}

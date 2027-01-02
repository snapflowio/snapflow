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

package vm

import (
	"context"
	"fmt"
	"log/slog"
	"os"
	"strings"

	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/jail/scopes"
	"github.com/snapflowio/microvm-go/internal/vm/vmspec"
	"github.com/snapflowio/microvm-go/internal/vmm"
)

const DirectoryMode = 0o700

type Config struct {
	Paths                datadir.Layout
	KernelPath           string
	InitrdPath           string
	Backend              vmm.Backend
	Identities           *jail.IdentityRegistry
	SerialConsole        bool
	TransparentHugePages bool
	OfferedVCPUs         int
	Logger               *slog.Logger
}

type Launcher struct {
	paths                datadir.Layout
	logger               *slog.Logger
	kernelPath           string
	initrdPath           string
	backend              vmm.Backend
	identities           *jail.IdentityRegistry
	memory               vmm.MemoryPolicy
	serialConsole        bool
	transparentHugePages bool
	offeredVCPUs         int
}

func NewLauncher(config Config) *Launcher {
	return &Launcher{
		paths:                config.Paths,
		logger:               config.Logger,
		kernelPath:           strings.TrimSpace(config.KernelPath),
		initrdPath:           strings.TrimSpace(config.InitrdPath),
		backend:              config.Backend,
		identities:           config.Identities,
		memory:               vmm.DefaultMemoryPolicy().Normalize(),
		serialConsole:        config.SerialConsole,
		transparentHugePages: config.TransparentHugePages,
		offeredVCPUs:         config.OfferedVCPUs,
	}
}

func (l *Launcher) VM(spec vmspec.Spec) *VM {
	return &VM{launcher: l, spec: spec}
}

func (l *Launcher) SuperviseCores(ctx context.Context) {
	scopes.SuperviseCores(ctx, l.offeredVCPUs, l.logger)
}

func (l *Launcher) Identities() *jail.IdentityRegistry {
	return l.identities
}

func (l *Launcher) VMMVersion() string {
	return l.backend.Version()
}

func (l *Launcher) VerifyBinary(ctx context.Context) error {
	_, err := l.backend.Binary(ctx)
	return err
}

func (l *Launcher) Binary(ctx context.Context) (string, error) {
	return l.backend.Binary(ctx)
}

func (l *Launcher) SocketPaths(instanceID string) (string, string) {
	return l.paths.InstanceAPISocket(instanceID), l.paths.InstanceVsock(instanceID)
}

func (l *Launcher) PrepareSnapshotDirectory(instanceID, path string) error {
	if err := os.MkdirAll(path, DirectoryMode); err != nil {
		return fmt.Errorf("create snapshot directory: %w", err)
	}
	identity, err := l.identities.Assign(instanceID)
	if err != nil {
		return fmt.Errorf("resolve VMM identity: %w", err)
	}
	if err := jail.GrantTree(path, identity.UID, identity.GID); err != nil {
		return fmt.Errorf("give the VMM its snapshot directory: %w", err)
	}
	return nil
}

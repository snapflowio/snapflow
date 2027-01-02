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

package builds

import (
	"log/slog"
	"time"

	"github.com/docker/go-units"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds/builder"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/scratch"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/microvm-go/internal/volumes/blockstore"
)

const (
	defaultMaxConcurrentBuilds  = 2
	warmBuilderLimit            = 2
	warmReaderLimit             = 4
	defaultBuilderCPUVCPUs      = 2
	defaultBuilderMemoryGiB     = 4
	defaultMaxContextArchiveMiB = 1024
	defaultMaxContextEntries    = 100_000
	defaultMaxImageGiB          = 10
	defaultBuildTimeout         = 15 * time.Minute

	maxConcurrentReads = 4

	readerCPUVCPUs     = 1
	readerMemoryGiB    = 1
	readerWorkspaceGiB = 8
	readerKeySuffix    = "-reader"
)

type Config struct {
	BuilderImage         string
	MaxConcurrent        int
	CPUVCPUs             int64
	MemoryGiB            int64
	WorkspaceGiB         int64
	MaxContextArchiveMiB int64
	MaxContextEntries    int
	MaxImageGiB          int64
	Timeout              time.Duration
	MachineGateway       string
	Paths                datadir.Layout
	Images               *images.Store
	Scratch              *scratch.Store
	Transfers            transfer.Policy
	Admission            *admission.Controller
	Filesystems          blockstore.Filesystems
	ReclaimDisk          admission.ReclaimFunc
	VMs                  builder.VM
	Logger               *slog.Logger
}

func (c Config) Normalize() Config {
	if c.BuilderImage == "" {
		c.BuilderImage = microvm.DefaultBuilderImage
	}
	if c.MaxConcurrent <= 0 {
		c.MaxConcurrent = defaultMaxConcurrentBuilds
	}
	if c.CPUVCPUs <= 0 {
		c.CPUVCPUs = defaultBuilderCPUVCPUs
	}
	if c.MemoryGiB <= 0 {
		c.MemoryGiB = defaultBuilderMemoryGiB
	}
	if c.MaxContextArchiveMiB <= 0 {
		c.MaxContextArchiveMiB = defaultMaxContextArchiveMiB
	}
	if c.MaxContextEntries <= 0 {
		c.MaxContextEntries = defaultMaxContextEntries
	}
	if c.MaxImageGiB <= 0 {
		c.MaxImageGiB = defaultMaxImageGiB
	}
	if c.Timeout <= 0 {
		c.Timeout = defaultBuildTimeout
	}
	return c
}

func (c Config) buildSize() builder.Size {
	return builder.Size{WarmLimit: warmBuilderLimit, CPUVCPUs: c.CPUVCPUs, MemoryGiB: c.MemoryGiB, WorkspaceGiB: c.WorkspaceGiB}
}

func readerSize() builder.Size {
	return builder.Size{
		KeySuffix:    readerKeySuffix,
		WarmLimit:    warmReaderLimit,
		CPUVCPUs:     readerCPUVCPUs,
		MemoryGiB:    readerMemoryGiB,
		WorkspaceGiB: readerWorkspaceGiB,
	}
}

func (c Config) contextBytes() int64 { return c.WorkspaceGiB * units.GiB }

func (c Config) imageBytes() int64 { return c.MaxImageGiB * units.GiB }

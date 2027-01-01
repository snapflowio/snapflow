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
	"context"
	"fmt"

	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/gpu"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instances"
	"github.com/snapflowio/microvm-go/internal/jail"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/templates"
	"github.com/snapflowio/microvm-go/internal/vm"
	"github.com/snapflowio/microvm-go/internal/volumes"
)

const dataDirMode = 0o755

type Engine struct {
	manager   *instances.Manager
	images    *images.Store
	volumes   *volumes.Manager
	templates *templates.Cache
	builds    *builds.Manager
	networks  *network.Manager
	admission *admission.Controller
	launcher  *vm.Launcher
	prepared  microvm.Prepared
	features  microvm.Features
	gpus      *gpu.Allocator
	dataDir   string
}

func Open(ctx context.Context, cfg Config, opts ...Option) (*Engine, error) {
	logger := resolveOptions(opts).logger
	valid, err := cfg.validated()
	if err != nil {
		return nil, err
	}
	paths := datadir.New(valid.dataDir)
	if err := trustedpath.Create(paths.DataDir(), dataDirMode); err != nil {
		return nil, fmt.Errorf("create microvm data dir: %w", err)
	}
	if err := adoptIsolation(paths, cfg.Assets.Isolation); err != nil {
		return nil, err
	}
	identities, err := jail.OpenIdentityRegistry(paths.SystemJailIdentitiesDir(), identitySpan(cfg.Assets))
	if err != nil {
		return nil, err
	}
	launcher, err := newLauncher(cfg, paths, identities, logger)
	if err != nil {
		return nil, err
	}
	opened := &Engine{launcher: launcher, dataDir: paths.DataDir()}
	if err := opened.compose(cfg, valid, paths, logger); err != nil {
		return nil, err
	}
	if err := opened.manager.Recover(ctx); err != nil {
		return nil, fmt.Errorf("recover instance state: %w", err)
	}
	if opened.prepared, err = opened.prepare(ctx, cfg.Guest); err != nil {
		return nil, err
	}
	return opened, nil
}

func (e *Engine) Prepared() microvm.Prepared {
	return e.prepared
}

func (e *Engine) Features() microvm.Features {
	return e.features
}

func (e *Engine) Run(ctx context.Context) error {
	return e.manager.Run(ctx)
}

func (e *Engine) Shutdown(ctx context.Context) error {
	return e.manager.Shutdown(ctx)
}

func (e *Engine) Capacity(ctx context.Context) (microvm.Capacity, error) {
	return e.manager.Capacity(ctx)
}

func (e *Engine) Allocated(ctx context.Context) (microvm.Allocation, error) {
	return e.manager.Allocated(ctx)
}

func (e *Engine) SupportAllocation(ctx context.Context) (microvm.Allocation, error) {
	return e.manager.SupportAllocation(ctx)
}

func (e *Engine) GPUCards() ([]microvm.GPUCard, error) {
	return e.gpus.Cards()
}

func GPUFeatures() []guest.Feature {
	return gpu.GuestFeatures()
}

func (e *Engine) OfferGPUs(offering func(microvm.GPUCard) microvm.GPUOffering) {
	e.gpus.Offer(offering)
}

func (e *Engine) Instances() Instances {
	return Instances{engine: e}
}

func (e *Engine) Images() Images {
	return Images{engine: e}
}

func (e *Engine) Volumes() Volumes {
	return Volumes{engine: e}
}

func (e *Engine) Templates() Templates {
	return Templates{engine: e}
}

func (e *Engine) Disk() Disk {
	return Disk{engine: e}
}

func (e *Engine) Network() Network {
	return Network{engine: e}
}

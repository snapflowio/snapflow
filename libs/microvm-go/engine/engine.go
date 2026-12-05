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
	"os"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/admission"
	"github.com/snapflowio/microvm-go/internal/builds"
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
}

func Open(ctx context.Context, cfg Config) (*Engine, error) {
	managerConfig, err := managerConfiguration(cfg)
	if err != nil {
		return nil, err
	}
	if err := os.MkdirAll(managerConfig.Paths.DataDir(), dataDirMode); err != nil {
		return nil, fmt.Errorf("create microvm data dir: %w", err)
	}
	identities, err := jail.OpenIdentityRegistry(managerConfig.Paths.SystemJailIdentitiesDir())
	if err != nil {
		return nil, err
	}
	launcher, err := newLauncher(cfg, managerConfig.Paths, identities)
	if err != nil {
		return nil, err
	}
	managerConfig.Launcher = launcher
	manager, err := instances.NewManager(ctx, managerConfig)
	if err != nil {
		return nil, err
	}
	if err := manager.Recover(ctx); err != nil {
		return nil, fmt.Errorf("recover instance state: %w", err)
	}
	opened := &Engine{
		manager:   manager,
		images:    manager.Images(),
		volumes:   manager.Volumes(),
		templates: manager.Templates(),
		builds:    manager.Builds(),
		networks:  manager.Networks(),
		admission: manager.Admission(),
		launcher:  launcher,
	}
	if opened.prepared, err = opened.prepare(ctx, cfg.Guest); err != nil {
		return nil, err
	}
	return opened, nil
}

func (e *Engine) Prepared() microvm.Prepared {
	return e.prepared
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

func (e *Engine) Network() Network {
	return Network{engine: e}
}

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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
)

type Images struct {
	engine *Engine
}

func (s Images) Pull(ctx context.Context, name string, registry *microvm.Registry, platform string) error {
	defer s.engine.admission.RequestSample()
	_, err := s.engine.images.Materialize(ctx, name, registry, platform)
	return err
}

func (s Images) PrepareGuest(
	ctx context.Context, platform string, bundles []guest.Bundle, capabilities []guest.Feature, report func(microvm.BundleDownload),
) error {
	defer s.engine.admission.RequestSample()
	return s.engine.images.PrepareGuest(ctx, platform, bundles, capabilities, report)
}

func (s Images) Push(ctx context.Context, tag string, registry *microvm.Registry) error {
	return s.engine.images.PushTag(ctx, tag, registry)
}

func (s Images) Tag(ctx context.Context, name, tag string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	return s.engine.images.Tag(name, tag)
}

func (s Images) Remove(ctx context.Context, name string) error {
	defer s.engine.admission.RequestSample()
	return s.engine.images.Remove(ctx, name)
}

func (s Images) SetWanted(names []string) {
	defer s.engine.admission.RequestSample()
	s.engine.images.SetWanted(names)
}

func (s Images) Keep(name string) {
	s.engine.images.Keep(name)
}

func (s Images) Inspect(ctx context.Context, name string, registry *microvm.Registry, platform string) (microvm.ImageInfo, error) {
	return s.engine.images.Inspect(ctx, name, registry, platform)
}

func (s Images) Get(ctx context.Context, name string) (microvm.ImageInfo, error) {
	return s.engine.images.Get(ctx, name)
}

func (s Images) Count(ctx context.Context) (int, error) {
	if err := ctx.Err(); err != nil {
		return 0, err
	}
	return s.engine.images.Count()
}

func (s Images) Digests(ctx context.Context) ([]string, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	digests, err := s.engine.images.ReadyDigests()
	if err != nil {
		return nil, fmt.Errorf("list prepared image digests: %w", err)
	}
	return digests, nil
}

func (s Images) Build(ctx context.Context, request microvm.BuildRequest) error {
	defer s.engine.admission.RequestSample()
	_, err := s.engine.builds.Build(ctx, request)
	return err
}

func (s Images) PrepareCompose(ctx context.Context, request microvm.ComposeRequest) (microvm.ComposeProject, error) {
	defer s.engine.admission.RequestSample()
	return s.engine.builds.PrepareCompose(ctx, request)
}

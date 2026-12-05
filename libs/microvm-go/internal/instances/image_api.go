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

package instances

import (
	"context"
	"encoding/json"
	"fmt"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) PullImage(ctx context.Context, imageName string, registryDTO *microvm.Registry, platform string) error {
	defer m.admission.RequestSample()
	_, err := m.images.Materialize(ctx, imageName, registryDTO, platform)
	return err
}

func (m *Manager) BuildImage(ctx context.Context, request microvm.BuildRequest) error {
	defer m.admission.RequestSample()
	_, err := m.builds.Build(ctx, request)
	return err
}

func (m *Manager) TagImage(ctx context.Context, imageName, tag string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	return m.images.Tag(imageName, tag)
}

func (m *Manager) PushImage(ctx context.Context, tag string, registryDTO *microvm.Registry) error {
	return m.images.PushTag(ctx, tag, registryDTO)
}

func (m *Manager) RemoveImage(ctx context.Context, imageName string) error {
	defer m.admission.RequestSample()
	return m.images.Remove(ctx, imageName)
}

func (m *Manager) ImageInfo(ctx context.Context, imageName string) (microvm.ImageInfo, error) {
	return m.images.Get(ctx, imageName)
}

func (m *Manager) InspectImage(ctx context.Context, imageName string, registry *microvm.Registry, platform string) (microvm.ImageInfo, error) {
	return m.images.Inspect(ctx, imageName, registry, platform)
}

func (m *Manager) PreparePlatformBundles(ctx context.Context, platform string, capabilities []guest.SandboxCapability) ([]microvm.PreparedBundle, error) {
	return m.images.PrepareBundles(ctx, platform, capabilities)
}

func (m *Manager) protectedImageDirs() (map[string]bool, error) {
	instances, err := instancestore.ListRecords(m.paths)
	if err != nil {
		return nil, fmt.Errorf("list instance metadata: %w", err)
	}
	protected := make(map[string]bool)
	for _, instance := range instances {
		protectInstanceImages(protected, instance)
	}
	records, err := m.snapshots.Store().ListRecords()
	if err != nil {
		return nil, fmt.Errorf("list snapshot records: %w", err)
	}
	for _, record := range records {
		var metadata instancestore.Record
		if err := json.Unmarshal(record.StoredMetadata, &metadata); err != nil {
			return nil, fmt.Errorf("decode snapshot %s metadata: %w", record.Snapshot.ID, err)
		}
		protectInstanceImages(protected, metadata)
	}
	return protected, nil
}

func protectInstanceImages(protected map[string]bool, metadata instancestore.Record) {
	if strings.TrimSpace(metadata.RootfsDisk) != "" {
		protected[filepath.Dir(metadata.RootfsDisk)] = true
	}
	for _, platformBundle := range metadata.PlatformBundles {
		if strings.TrimSpace(platformBundle.DiskPath) != "" {
			protected[filepath.Dir(platformBundle.DiskPath)] = true
		}
	}
}

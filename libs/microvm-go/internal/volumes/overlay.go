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

package volumes

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/docker/go-units"

	"github.com/snapflowio/microvm-go/internal/fs/ext4"
	"github.com/snapflowio/microvm-go/internal/fs/filecopy"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	defaultOverlayBytes int64 = 10 * units.GiB
	minOverlayBytes     int64 = 64 * units.MiB
)

func (m *Manager) CreateOverlay(ctx context.Context, path string, sizeGiB int64) error {
	sizeBytes := sizeGiB * units.GiB
	if sizeBytes <= 0 {
		sizeBytes = defaultOverlayBytes
	}
	sizeBytes = ext4.AlignToBlock(max(sizeBytes, minOverlayBytes))
	template := m.paths.SystemOverlayTemplate(sizeBytes)
	if err := m.prepareOverlayTemplate(ctx, template, sizeBytes); err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(path), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create overlay directory: %w", err)
	}
	if err := filecopy.File(ctx, template, path); err != nil {
		return fmt.Errorf("clone empty overlay disk: %w", err)
	}
	return nil
}

func (m *Manager) prepareOverlayTemplate(ctx context.Context, template string, sizeBytes int64) error {
	prepared := m.overlayTemplates.DoChan(template, func() (any, error) {
		return nil, ensureOverlayTemplate(context.WithoutCancel(ctx), template, sizeBytes)
	})
	select {
	case result := <-prepared:
		return result.Err
	case <-ctx.Done():
		return context.Cause(ctx)
	}
}

func ensureOverlayTemplate(ctx context.Context, template string, sizeBytes int64) error {
	if info, err := os.Stat(template); err == nil && info.Size() == sizeBytes {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(template), fileio.PrivateDirectory); err != nil {
		return fmt.Errorf("create overlay template directory: %w", err)
	}
	if err := ext4.Create(ctx, template, sizeBytes, nil); err != nil {
		return fmt.Errorf("prepare overlay template: %w", err)
	}
	return nil
}

func (m *Manager) GrowOverlay(ctx context.Context, path string, targetGiB int64) error {
	if path == "" {
		return errors.New("overlay disk path is required")
	}
	if err := m.filesystems.grow(ctx, path, ext4.AlignToBlock(targetGiB*units.GiB), nil); err != nil {
		return fmt.Errorf("grow overlay disk: %w", err)
	}
	return nil
}

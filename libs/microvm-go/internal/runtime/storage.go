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

package runtime

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"github.com/snapflowio/microvm-go/internal/ext4"
	"github.com/snapflowio/microvm-go/internal/filecopy"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	defaultOverlayBytes int64 = 10 * 1024 * 1024 * 1024
	minOverlayBytes     int64 = 64 * 1024 * 1024
)

func (b *Backend) createOverlayDisk(ctx context.Context, path string, sizeGiB int64) error {
	sizeBytes := gibibytes(sizeGiB)
	if sizeBytes <= 0 {
		sizeBytes = defaultOverlayBytes
	}
	sizeBytes = ext4.AlignToBlock(max(sizeBytes, minOverlayBytes))
	template := b.paths.SystemOverlayTemplate(sizeBytes)
	prepared := <-b.overlayTemplates.DoChan(template, func() (any, error) {
		return template, ensureOverlayTemplate(ctx, template, sizeBytes)
	})
	if prepared.Err != nil {
		return prepared.Err
	}
	if err := os.MkdirAll(filepath.Dir(path), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create overlay directory: %w", err)
	}
	if err := filecopy.File(ctx, template, path); err != nil {
		return fmt.Errorf("clone empty overlay disk: %w", err)
	}
	return nil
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

func (b *Backend) growOverlayDisk(ctx context.Context, path string, targetGiB int64) error {
	if path == "" {
		return errors.New("overlay disk path is required")
	}
	if err := b.filesystems.Grow(ctx, path, ext4.AlignToBlock(gibibytes(targetGiB)), nil); err != nil {
		return fmt.Errorf("grow overlay disk: %w", err)
	}
	return nil
}

func gibibytes(value int64) int64 {
	return value * bytesPerGiB
}

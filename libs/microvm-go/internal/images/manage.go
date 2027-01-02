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

package images

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

func (s *Store) PushTag(ctx context.Context, tag string, registry *microvm.Registry) error {
	_, image, err := s.loadImage(tag)
	if err != nil {
		return err
	}
	return s.Push(ctx, image, tag, registry)
}

func (s *Store) Remove(ctx context.Context, imageName string) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	record, err := s.ReadReference(imageName)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if errors.Is(err, errCorruptMetadata) {
		return s.quarantineCorrupt(ctx, imageName, err)
	}
	if err != nil {
		return err
	}
	if s.isPinned(imageName, record) {
		return nil
	}
	if err := s.unlinkReference(imageName); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	protected, err := s.protected.ProtectedImageDirs()
	if err != nil {
		return fmt.Errorf("find images held by runtimes: %w", err)
	}
	if err := s.release(ctx, record, protected); err != nil {
		return fmt.Errorf("release image %s: %w", imageName, err)
	}
	return nil
}

func (s *Store) ReleaseOrphans(ctx context.Context) error {
	protected, err := s.protected.ProtectedImageDirs()
	if err != nil {
		return fmt.Errorf("find images held by runtimes: %w", err)
	}
	released, err := s.releaseOrphans(ctx, protected, func(record Record) bool {
		return s.isPinned(record.Reference, record)
	})
	if released > 0 {
		s.logger.InfoContext(ctx, "orphaned images released", "released", released)
	}
	return err
}

func (s *Store) isPinned(imageName string, record Record) bool {
	for _, image := range s.pinned {
		if image == imageName || strings.HasSuffix(image, imageref.DigestSeparator+record.Digest) {
			return true
		}
	}
	return false
}

func (s *Store) Get(ctx context.Context, imageName string) (microvm.ImageInfo, error) {
	if err := ctx.Err(); err != nil {
		return microvm.ImageInfo{}, err
	}
	record, err := s.ReadReference(imageName)
	if errors.Is(err, errCorruptMetadata) {
		if quarantineErr := s.quarantineCorrupt(ctx, imageName, err); quarantineErr != nil {
			return microvm.ImageInfo{}, errors.Join(err, quarantineErr)
		}
		return microvm.ImageInfo{}, fmt.Errorf("%w: %w", os.ErrNotExist, err)
	}
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	return record.Info(), nil
}

func (s *Store) quarantineCorrupt(ctx context.Context, imageName string, cause error) error {
	s.logger.ErrorContext(ctx, "Quarantining an image whose metadata is corrupt", "image", imageName, "error", cause)
	protected, err := s.protected.ProtectedImageDirs()
	if err != nil {
		return fmt.Errorf("find images held by runtimes: %w", err)
	}
	if err := s.quarantine(imageName, protected); err != nil {
		return fmt.Errorf("quarantine corrupt image %s: %w", imageName, err)
	}
	return nil
}

func (s *Store) Inspect(ctx context.Context, imageName string, registry *microvm.Registry, platform string) (microvm.ImageInfo, error) {
	record, err := s.resolve(ctx, imageName, registry, platform)
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	return record.Info(), nil
}

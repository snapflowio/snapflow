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

	"github.com/docker/go-units"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	exportWorkspacePrefix      = "export-"
	exportCompressionSlackBits = 10
	exportArchiveSlack         = 16 * units.MiB
)

func ParseExportReference(value string) (Reference, error) {
	reference := strings.TrimSpace(value)
	if reference == "" {
		return Reference{}, errors.New("export reference is required")
	}
	parsed, err := ParseReference(reference)
	if err != nil {
		return Reference{}, fmt.Errorf("validate export reference: %w", err)
	}
	if parsed.IsDigest() {
		return Reference{}, errors.New("export reference must use a tag")
	}
	return parsed, nil
}

func ExportArchiveLimit(contentBytes int64) int64 {
	return contentBytes + contentBytes>>exportCompressionSlackBits + exportArchiveSlack
}

func (s *Store) ExportWorkspace(instanceID string) (string, error) {
	if err := os.MkdirAll(s.paths.SystemBuildsDir(), fileio.SharedDirectory); err != nil {
		return "", fmt.Errorf("create image export directory: %w", err)
	}
	workDir, err := os.MkdirTemp(s.paths.SystemBuildsDir(), exportWorkspacePrefix+instanceID+"-*")
	if err != nil {
		return "", fmt.Errorf("create image export workspace: %w", err)
	}
	return workDir, nil
}

func (s *Store) PushExported(ctx context.Context, image v1.Image, reference Reference, registry *microvm.Registry) (microvm.ImageInfo, error) {
	if err := s.Push(ctx, image, reference.String(), registry); err != nil {
		return microvm.ImageInfo{}, err
	}
	metadata, err := metadataFromImage(reference.String(), reference.Repository(), image)
	if err != nil {
		return microvm.ImageInfo{}, err
	}
	return recordFromMetadata(metadata, StatusResolved, metadata.SizeBytes).Info(), nil
}

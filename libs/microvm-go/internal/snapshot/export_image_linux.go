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

//go:build linux

package snapshot

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sort"

	"github.com/google/go-containerregistry/pkg/compression"
	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/empty"
	"github.com/google/go-containerregistry/pkg/v1/mutate"
	"github.com/google/go-containerregistry/pkg/v1/tarball"
	"github.com/google/go-containerregistry/pkg/v1/types"
	"github.com/snapflowio/microvm-go/imagecache"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
	"github.com/snapflowio/microvm-go/internal/state"
)

const rootfsLayerFile = "rootfs.tar.zst"

type fileLayer struct {
	v1.Layer
	path string
}

func (layer fileLayer) CompressedPath() string {
	return layer.path
}

type RootfsArchiver func(ctx context.Context, metadata state.InstanceMetadata, destination io.Writer) error

func ExportStoppedImage(
	ctx context.Context,
	metadata state.InstanceMetadata,
	record imagecache.ImageRecord,
	workDir string,
	archive RootfsArchiver,
) (imagecache.Image, error) {
	if metadata.RootfsDisk == "" || metadata.OverlayDisk == "" {
		return nil, errors.New("instance disks are not available for backup export")
	}
	layerPath := filepath.Join(workDir, rootfsLayerFile)
	if err := writeRootfsLayer(ctx, metadata, layerPath, archive); err != nil {
		return nil, err
	}
	return backupImage(layerPath, metadata, record)
}

func writeRootfsLayer(ctx context.Context, metadata state.InstanceMetadata, layerPath string, archive RootfsArchiver) error {
	file, err := os.OpenFile(layerPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, filemode.PrivateFile)
	if err != nil {
		return fmt.Errorf("create backup layer: %w", err)
	}
	archiveErr := archive(ctx, metadata, file)
	if err := errors.Join(archiveErr, resourcecleanup.Close(file, "backup layer file")); err != nil {
		return fmt.Errorf("write backup layer: %w", err)
	}
	return nil
}

func backupImage(layerPath string, metadata state.InstanceMetadata, record imagecache.ImageRecord) (imagecache.Image, error) {
	layer, err := tarball.LayerFromFile(layerPath, tarball.WithCompression(compression.ZStd), tarball.WithMediaType(types.OCILayerZStd))
	if err != nil {
		return nil, fmt.Errorf("create backup layer: %w", err)
	}
	base := mutate.ConfigMediaType(mutate.MediaType(empty.Image, types.OCIManifestSchema1), types.OCIConfigJSON)
	img, err := mutate.AppendLayers(base, fileLayer{Layer: layer, path: layerPath})
	if err != nil {
		return nil, fmt.Errorf("create backup image: %w", err)
	}
	config, err := img.ConfigFile()
	if err != nil {
		return nil, fmt.Errorf("read backup image config: %w", err)
	}
	platform, err := imagecache.ParsePlatform(record.Platform)
	if err != nil {
		return nil, err
	}
	config.OS = platform.OS
	config.Architecture = platform.Architecture
	config.Variant = platform.Variant
	entrypoint := record.Entrypoint
	if len(metadata.Entrypoint) > 0 {
		entrypoint = metadata.Entrypoint
	}
	config.Config = v1.Config{
		Entrypoint: append([]string(nil), entrypoint...),
		Cmd:        append([]string(nil), record.Cmd...),
		Env:        envMapToSlice(mergeMaps(record.Env, metadata.Env)),
		Labels:     cloneMap(record.Labels),
		WorkingDir: record.WorkingDir,
	}
	img, err = mutate.ConfigFile(img, config)
	if err != nil {
		return nil, fmt.Errorf("write backup image config: %w", err)
	}
	return img, nil
}

func envMapToSlice(values map[string]string) []string {
	if len(values) == 0 {
		return nil
	}
	keys := make([]string, 0, len(values))
	for key := range values {
		keys = append(keys, key)
	}
	sort.Strings(keys)
	out := make([]string, 0, len(values))
	for _, key := range keys {
		value := values[key]
		out = append(out, key+"="+value)
	}
	return out
}

func mergeMaps(base, overrides map[string]string) map[string]string {
	merged := cloneMap(base)
	if merged == nil && len(overrides) > 0 {
		merged = make(map[string]string, len(overrides))
	}
	for key, value := range overrides {
		merged[key] = value
	}
	return merged
}

func cloneMap(values map[string]string) map[string]string {
	if len(values) == 0 {
		return nil
	}
	out := make(map[string]string, len(values))
	for key, value := range values {
		out[key] = value
	}
	return out
}

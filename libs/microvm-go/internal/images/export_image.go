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
	"io"
	"maps"
	"os"
	"path/filepath"
	"sort"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/empty"
	"github.com/google/go-containerregistry/pkg/v1/mutate"
	"github.com/google/go-containerregistry/pkg/v1/partial"
	"github.com/google/go-containerregistry/pkg/v1/tarball"
	registrytypes "github.com/google/go-containerregistry/pkg/v1/types"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/rootfsexport"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

const (
	rootfsLayerFile = "rootfs.tar.zst"
)

type fileLayer struct {
	v1.Layer
	path string
}

func (layer fileLayer) CompressedPath() string {
	return layer.path
}

type compressedFileLayer struct {
	path    string
	archive rootfsexport.Archive
}

func (layer compressedFileLayer) Digest() (v1.Hash, error) {
	return v1.NewHash(digest.NewDigestFromBytes(digest.SHA256, layer.archive.CompressedSHA256[:]).String())
}

func (layer compressedFileLayer) DiffID() (v1.Hash, error) {
	return v1.NewHash(digest.NewDigestFromBytes(digest.SHA256, layer.archive.UncompressedSHA256[:]).String())
}

func (layer compressedFileLayer) Compressed() (io.ReadCloser, error) {
	return os.Open(layer.path)
}

func (layer compressedFileLayer) Size() (int64, error) {
	return layer.archive.CompressedBytes, nil
}

func (layer compressedFileLayer) MediaType() (registrytypes.MediaType, error) {
	return registrytypes.OCILayerZStd, nil
}

type ExportOverrides struct {
	Entrypoint []string
	Command    []string
	Env        map[string]string
}

type RootfsArchiver func(ctx context.Context, destination io.Writer) (rootfsexport.Archive, error)

func BuildExported(
	ctx context.Context,
	record Record,
	overrides ExportOverrides,
	workDir string,
	archive RootfsArchiver,
) (v1.Image, error) {
	layerPath := filepath.Join(workDir, rootfsLayerFile)
	archived, err := writeRootfsLayer(ctx, layerPath, archive)
	if err != nil {
		return nil, err
	}
	return backupImage(compressedFileLayer{path: layerPath, archive: archived}, overrides, record)
}

func writeRootfsLayer(ctx context.Context, layerPath string, archive RootfsArchiver) (rootfsexport.Archive, error) {
	file, err := os.OpenFile(layerPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, fileio.PrivateFile)
	if err != nil {
		return rootfsexport.Archive{}, fmt.Errorf("create backup layer: %w", err)
	}
	archived, archiveErr := archive(ctx, file)
	if err := errors.Join(archiveErr, fileio.Close(file, "backup layer file")); err != nil {
		return rootfsexport.Archive{}, fmt.Errorf("write backup layer: %w", err)
	}
	return archived, nil
}

func backupImage(compressed compressedFileLayer, overrides ExportOverrides, record Record) (v1.Image, error) {
	layer, err := partial.CompressedToLayer(compressed)
	if err != nil {
		return nil, fmt.Errorf("create backup layer: %w", err)
	}
	platform, err := imageref.ParsePlatform(record.Platform)
	if err != nil {
		return nil, err
	}
	entrypoint, command := record.Entrypoint, record.Cmd
	if len(overrides.Entrypoint) > 0 {
		entrypoint, command = overrides.Entrypoint, nil
	}
	if len(overrides.Command) > 0 {
		command = overrides.Command
	}
	return singleLayerImage(fileLayer{Layer: layer, path: compressed.path}, platform, v1.Config{
		Entrypoint: append([]string(nil), entrypoint...),
		Cmd:        append([]string(nil), command...),
		User:       record.User,
		Env:        envMapToSlice(mergeMaps(record.Env, overrides.Env)),
		Labels:     maps.Clone(record.Labels),
		WorkingDir: record.WorkingDir,
		StopSignal: record.StopSignal,
	})
}

func FromLayerFile(path string) (v1.Image, error) {
	layer, err := tarball.LayerFromFile(path, tarball.WithMediaType(registrytypes.OCILayer))
	if err != nil {
		return nil, fmt.Errorf("read the image layer: %w", err)
	}
	return singleLayerImage(fileLayer{Layer: layer, path: path}, imageref.MachinePlatform(), v1.Config{})
}

func singleLayerImage(layer fileLayer, platform imageref.Platform, settings v1.Config) (v1.Image, error) {
	base := mutate.ConfigMediaType(mutate.MediaType(empty.Image, registrytypes.OCIManifestSchema1), registrytypes.OCIConfigJSON)
	img, err := mutate.AppendLayers(base, layer)
	if err != nil {
		return nil, fmt.Errorf("create the image: %w", err)
	}
	config, err := img.ConfigFile()
	if err != nil {
		return nil, fmt.Errorf("read the image config: %w", err)
	}
	config.OS = platform.OS
	config.Architecture = platform.Architecture
	config.Variant = platform.Variant
	config.Config = settings
	img, err = mutate.ConfigFile(img, config)
	if err != nil {
		return nil, fmt.Errorf("write the image config: %w", err)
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
	merged := maps.Clone(base)
	if merged == nil {
		merged = make(map[string]string, len(overrides))
	}
	maps.Copy(merged, overrides)
	return merged
}

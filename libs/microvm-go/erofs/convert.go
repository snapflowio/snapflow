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

package erofs

import (
	"bufio"
	"context"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"time"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	registrytypes "github.com/google/go-containerregistry/pkg/v1/types"
	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	formatterStreamBufferBytes = 1 << 20
	rootfsLayersType           = "layers"
)

type ConvertRequest struct {
	Image    v1.Image
	DiskPath string
	WorkDir  string
	Identity string
}

type LayerConversion struct {
	Digest            string
	MediaType         string
	CompressedBytes   int64
	UncompressedBytes int64
	Duration          time.Duration
}

type ConversionReport struct {
	Layers         []LayerConversion
	StreamDuration time.Duration
	MergeDuration  time.Duration
	DiskBytes      int64
}

func (f *Formatter) Convert(ctx context.Context, request ConvertRequest) (ConversionReport, error) {
	layers, diffIDs, err := rootfsLayers(request.Image)
	if err != nil {
		return ConversionReport{}, err
	}
	content, err := measureContent(layers)
	if err != nil {
		return ConversionReport{}, err
	}
	filesystemUUID, err := filesystemUUID(request.Identity)
	if err != nil {
		return ConversionReport{}, err
	}
	attempt := func(stream int64) (ConversionReport, error) {
		return f.convertWithin(ctx, request, layers, diffIDs, filesystemUUID, content.within(stream))
	}
	expected := streamLimit(content.expected)
	if capacity := f.builder.ContentCapacity(ctx, expected); capacity >= imageContentFloor {
		expected = min(expected, capacity)
	}
	report, err := attempt(expected)
	if contentOverflow(err) {
		capacity := f.builder.ContentCapacity(ctx, oversizedExpansion*expected)
		if largest := min(capacity, streamLimit(maximumImageContentBytes)); largest > expected {
			if removeErr := fileio.Remove(request.DiskPath, "oversized EROFS attempt"); removeErr != nil {
				return ConversionReport{}, errors.Join(err, removeErr)
			}
			report, err = attempt(largest)
		}
	}
	if err != nil {
		return ConversionReport{}, err
	}
	if report.DiskBytes, err = alignDiskFile(request.DiskPath); err != nil {
		return ConversionReport{}, err
	}
	return report, nil
}

func (f *Formatter) convertWithin(
	ctx context.Context,
	request ConvertRequest,
	layers []v1.Layer,
	diffIDs []v1.Hash,
	filesystemUUID string,
	bounds contentBounds,
) (ConversionReport, error) {
	startedAt := time.Now()
	report := ConversionReport{}
	if _, err := f.builder.Build(ctx, BuildRequest{
		DiskPath: request.DiskPath, WorkDir: request.WorkDir, FilesystemUUID: filesystemUUID,
		ContentLimit: bounds.stream,
		Stream: func(output io.Writer) error {
			var streamErr error
			report.Layers, streamErr = f.streamLayers(output, layers, diffIDs, bounds)
			report.StreamDuration = time.Since(startedAt)
			return streamErr
		},
	}); err != nil {
		return ConversionReport{}, err
	}
	report.MergeDuration = time.Since(startedAt) - report.StreamDuration
	return report, nil
}

func (f *Formatter) streamLayers(output io.Writer, layers []v1.Layer, diffIDs []v1.Hash, bounds contentBounds) ([]LayerConversion, error) {
	buffered := bufio.NewWriterSize(&boundedWriter{output: output, remaining: bounds.stream}, formatterStreamBufferBytes)
	flattener := newLayerFlattener(buffered, f.keepAttributes)
	if err := flattener.writeRoot(); err != nil {
		return nil, fmt.Errorf("write image root: %w", err)
	}
	reports := make([]LayerConversion, 0, len(layers))
	for index, layer := range layers {
		report, err := streamLayer(flattener, layer, diffIDs[index], bounds.layers[index])
		if err != nil {
			return nil, fmt.Errorf("layer %d: %w", index, err)
		}
		reports = append(reports, report)
	}
	if err := flattener.close(); err != nil {
		return nil, fmt.Errorf("finish image stream: %w", err)
	}
	if err := buffered.Flush(); err != nil {
		return nil, fmt.Errorf("flush image stream: %w", err)
	}
	return reports, nil
}

func streamLayer(flattener *layerFlattener, layer v1.Layer, diffID v1.Hash, limit int64) (report LayerConversion, resultErr error) {
	startedAt := time.Now()
	digest, err := layer.Digest()
	if err != nil {
		return LayerConversion{}, fmt.Errorf("read layer digest: %w", err)
	}
	mediaType, err := layer.MediaType()
	if err != nil {
		return LayerConversion{}, fmt.Errorf("read layer media type: %w", err)
	}
	size, err := layer.Size()
	if err != nil {
		return LayerConversion{}, fmt.Errorf("read layer size: %w", err)
	}
	stream, err := openLayer(layer, limit)
	if err != nil {
		return LayerConversion{}, err
	}
	defer func() {
		resultErr = errors.Join(resultErr, stream.Close())
	}()
	if err := flattener.apply(stream); err != nil {
		return LayerConversion{}, err
	}
	if err := stream.verify(diffID); err != nil {
		return LayerConversion{}, err
	}
	return LayerConversion{
		Digest: digest.String(), MediaType: string(mediaType),
		CompressedBytes: size, UncompressedBytes: stream.read,
		Duration: time.Since(startedAt),
	}, nil
}

func rootfsLayers(image v1.Image) ([]v1.Layer, []v1.Hash, error) {
	manifest, err := image.Manifest()
	if err != nil {
		return nil, nil, fmt.Errorf("read image manifest: %w", err)
	}
	config, err := image.ConfigFile()
	if err != nil {
		return nil, nil, fmt.Errorf("read image config: %w", err)
	}
	if manifest.Config.MediaType != registrytypes.OCIConfigJSON && manifest.Config.MediaType != registrytypes.DockerConfigJSON {
		return nil, nil, fmt.Errorf("image config has unsupported media type %s", manifest.Config.MediaType)
	}
	if config.RootFS.Type != rootfsLayersType {
		return nil, nil, fmt.Errorf("image has unsupported rootfs type %s", config.RootFS.Type)
	}
	if len(config.RootFS.DiffIDs) != len(manifest.Layers) {
		return nil, nil, fmt.Errorf("image rootfs diff_ids has %d entries but manifest has %d layers", len(config.RootFS.DiffIDs), len(manifest.Layers))
	}
	layers, err := image.Layers()
	if err != nil {
		return nil, nil, fmt.Errorf("read image layers: %w", err)
	}
	return layers, config.RootFS.DiffIDs, nil
}

func filesystemUUID(identity string) (string, error) {
	digest, err := v1.NewHash(identity)
	if err != nil {
		return "", fmt.Errorf("parse image identity %q: %w", identity, err)
	}
	raw, err := hex.DecodeString(digest.Hex)
	if err != nil || len(raw) < len(uuid.UUID{}) {
		return "", fmt.Errorf("image identity %q is not a hexadecimal digest", identity)
	}
	value, err := uuid.FromBytes(raw[:len(uuid.UUID{})])
	if err != nil {
		return "", fmt.Errorf("derive filesystem UUID: %w", err)
	}
	return value.String(), nil
}

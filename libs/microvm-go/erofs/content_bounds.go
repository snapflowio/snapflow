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
	"errors"
	"fmt"
	"io"
	"strings"

	v1 "github.com/google/go-containerregistry/pkg/v1"
)

const (
	typicalExpansion         = 4
	oversizedExpansion       = 4
	imageContentFloor        = 512 << 20
	maximumImageContentBytes = 256 << 30
	flattenSlackBits         = 2
	flattenSlackBytes        = 64 << 20
	maximumEntryPathBytes    = 4096
	maximumEntryDepth        = 256
	pathSeparator            = "/"
)

var (
	ErrImageTooLarge       = errors.New("image content exceeds the size this machine prepares")
	ErrLayerTooLarge       = errors.New("image layer expands beyond its size limit")
	ErrImageTooManyEntries = errors.New("image holds more files and directories than this machine prepares")
)

type contentBounds struct {
	layers []int64
	stream int64
}

type imageContent struct {
	layers   []layerSize
	expected int64
}

type layerSize struct {
	bytes      int64
	compressed bool
}

func measureContent(layers []v1.Layer) (imageContent, error) {
	sizes := make([]layerSize, len(layers))
	var expected int64
	for index, layer := range layers {
		size, err := measureLayer(layer)
		if err != nil {
			return imageContent{}, fmt.Errorf("layer %d: %w", index, err)
		}
		sizes[index] = size
		expected += size.bytes
		if size.compressed {
			expected += size.bytes * (typicalExpansion - 1)
		}
	}
	expected = max(expected, imageContentFloor)
	if expected > maximumImageContentBytes {
		return imageContent{}, fmt.Errorf("%w: more than %d bytes", ErrImageTooLarge, maximumImageContentBytes)
	}
	return imageContent{layers: sizes, expected: expected}, nil
}

func streamLimit(content int64) int64 {
	return content + content>>flattenSlackBits + flattenSlackBytes
}

func (content imageContent) within(stream int64) contentBounds {
	bounds := contentBounds{layers: make([]int64, len(content.layers)), stream: stream}
	for index, size := range content.layers {
		bounds.layers[index] = stream
		if !size.compressed {
			bounds.layers[index] = size.bytes
		}
	}
	return bounds
}

func measureLayer(layer v1.Layer) (layerSize, error) {
	size, err := layer.Size()
	if err != nil {
		return layerSize{}, fmt.Errorf("read layer size: %w", err)
	}
	mediaType, err := layer.MediaType()
	if err != nil {
		return layerSize{}, fmt.Errorf("read layer media type: %w", err)
	}
	compression, supported := layerCompressions()[mediaType]
	if !supported {
		return layerSize{}, fmt.Errorf("unsupported layer media type %q", mediaType)
	}
	if size < 0 || size > maximumImageContentBytes {
		return layerSize{}, fmt.Errorf("%w: a %d-byte layer", ErrImageTooLarge, size)
	}
	return layerSize{bytes: size, compressed: compression != layerUncompressed}, nil
}

func contentOverflow(err error) bool {
	return errors.Is(err, ErrImageTooLarge) || errors.Is(err, ErrLayerTooLarge)
}

type boundedWriter struct {
	output    io.Writer
	remaining int64
}

func (writer *boundedWriter) Write(content []byte) (int, error) {
	if int64(len(content)) > writer.remaining {
		return 0, fmt.Errorf("%w: the flattened root filesystem exceeds its limit", ErrImageTooLarge)
	}
	written, err := writer.output.Write(content)
	writer.remaining -= int64(written)
	return written, err
}

func validEntryPath(name string) error {
	if len(name) > maximumEntryPathBytes {
		return fmt.Errorf("entry path is %d bytes; at most %d are allowed", len(name), maximumEntryPathBytes)
	}
	if depth := strings.Count(name, pathSeparator); depth > maximumEntryDepth {
		return fmt.Errorf("entry path is %d directories deep; at most %d are allowed", depth, maximumEntryDepth)
	}
	return nil
}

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
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"hash"
	"io"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	registrytypes "github.com/google/go-containerregistry/pkg/v1/types"
	"github.com/klauspost/compress/zstd"
	"github.com/klauspost/pgzip"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	layerReadBufferBytes = 1 << 20
	zstdMaximumWindow    = 128 << 20
)

type layerCompression uint8

const (
	layerUncompressed layerCompression = iota
	layerGzip
	layerZstd
)

func layerCompressions() map[registrytypes.MediaType]layerCompression {
	return map[registrytypes.MediaType]layerCompression{
		registrytypes.OCIUncompressedLayer:           layerUncompressed,
		registrytypes.OCIUncompressedRestrictedLayer: layerUncompressed,
		registrytypes.DockerUncompressedLayer:        layerUncompressed,
		registrytypes.OCILayer:                       layerGzip,
		registrytypes.OCIRestrictedLayer:             layerGzip,
		registrytypes.DockerLayer:                    layerGzip,
		registrytypes.DockerForeignLayer:             layerGzip,
		registrytypes.OCILayerZStd:                   layerZstd,
	}
}

type layerStream struct {
	reader       io.Reader
	decompressor io.Closer
	compressed   io.Closer
	hash         hash.Hash
	read         int64
	limit        int64
}

func openLayer(layer v1.Layer, limit int64) (*layerStream, error) {
	mediaType, err := layer.MediaType()
	if err != nil {
		return nil, fmt.Errorf("read layer media type: %w", err)
	}
	compression, supported := layerCompressions()[mediaType]
	if !supported {
		return nil, fmt.Errorf("unsupported layer media type %q", mediaType)
	}
	compressed, err := layer.Compressed()
	if err != nil {
		return nil, fmt.Errorf("open layer blob: %w", err)
	}
	buffered := bufio.NewReaderSize(compressed, layerReadBufferBytes)
	stream := &layerStream{compressed: compressed, hash: sha256.New(), limit: limit}
	var decompressed io.Reader
	switch compression {
	case layerGzip:
		reader, err := pgzip.NewReader(buffered)
		if err != nil {
			return nil, errors.Join(fmt.Errorf("open gzip layer: %w", err), compressed.Close())
		}
		decompressed, stream.decompressor = reader, reader
	case layerZstd:
		reader, err := zstd.NewReader(buffered, zstd.WithDecoderMaxWindow(zstdMaximumWindow))
		if err != nil {
			return nil, errors.Join(fmt.Errorf("open zstd layer: %w", err), compressed.Close())
		}
		closer := reader.IOReadCloser()
		decompressed, stream.decompressor = closer, closer
	default:
		decompressed = buffered
	}
	stream.reader = io.TeeReader(decompressed, stream.hash)
	return stream, nil
}

func (s *layerStream) Read(buffer []byte) (int, error) {
	count, err := s.reader.Read(buffer)
	s.read += int64(count)
	if s.read > s.limit {
		return count, fmt.Errorf("%w: more than %d bytes", ErrLayerTooLarge, s.limit)
	}
	return count, err
}

func (s *layerStream) verify(diffID v1.Hash) error {
	if _, err := io.Copy(io.Discard, s); err != nil {
		return fmt.Errorf("read layer padding: %w", err)
	}
	if diffID.Algorithm != digest.SHA256.String() {
		return fmt.Errorf("unsupported layer diff ID algorithm %q", diffID.Algorithm)
	}
	if actual := hex.EncodeToString(s.hash.Sum(nil)); actual != diffID.Hex {
		return fmt.Errorf("layer diff ID is %s:%s, expected %s", digest.SHA256.String(), actual, diffID)
	}
	return nil
}

func (s *layerStream) Close() error {
	var closeErrors []error
	if s.decompressor != nil {
		closeErrors = append(closeErrors, fileio.Close(s.decompressor, "layer decompressor"))
	}
	closeErrors = append(closeErrors, fileio.Close(s.compressed, "layer blob"))
	return errors.Join(closeErrors...)
}

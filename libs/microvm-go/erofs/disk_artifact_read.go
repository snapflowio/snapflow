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
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"
	"strconv"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/klauspost/compress/zstd"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

type DiskArtifact struct {
	image      v1.Image
	layer      v1.Descriptor
	diskDigest v1.Hash
	diskSize   int64
}

func OpenDiskArtifact(artifact v1.Image, expectedDigest string) (DiskArtifact, error) {
	artifactDigest, err := artifact.Digest()
	if err != nil {
		return DiskArtifact{}, fmt.Errorf("read digest: %w", err)
	}
	if artifactDigest.String() != expectedDigest {
		return DiskArtifact{}, fmt.Errorf("registry returned digest %s", artifactDigest)
	}
	manifest, err := artifact.Manifest()
	if err != nil {
		return DiskArtifact{}, fmt.Errorf("read manifest: %w", err)
	}
	if manifest.ArtifactType != DiskArtifactType || manifest.Config.MediaType != emptyConfigMediaType {
		return DiskArtifact{}, fmt.Errorf("artifact type %q is not %q", manifest.ArtifactType, DiskArtifactType)
	}
	if len(manifest.Layers) != 1 || manifest.Layers[0].MediaType != DiskLayerMediaType {
		return DiskArtifact{}, fmt.Errorf("artifact must hold exactly one %s layer", DiskLayerMediaType)
	}
	layer := manifest.Layers[0]
	diskDigest, err := v1.NewHash(layer.Annotations[diskDigestAnnotation])
	if err != nil || diskDigest.Algorithm != digest.SHA256.String() {
		return DiskArtifact{}, errors.Join(errors.New("filesystem digest annotation is invalid"), err)
	}
	diskSize, err := strconv.ParseInt(layer.Annotations[diskSizeAnnotation], 10, 64)
	if err != nil || diskSize <= 0 {
		return DiskArtifact{}, errors.Join(errors.New("filesystem size annotation is invalid"), err)
	}
	return DiskArtifact{image: artifact, layer: layer, diskDigest: diskDigest, diskSize: diskSize}, nil
}

func (a DiskArtifact) CompressedBytes() int64 {
	return a.layer.Size
}

func (a DiskArtifact) WriteDisk(diskPath string, received io.Writer) (written int64, resultErr error) {
	layer, err := a.image.LayerByDigest(a.layer.Digest)
	if err != nil {
		return 0, fmt.Errorf("read disk artifact layer: %w", err)
	}
	download, err := layer.Compressed()
	if err != nil {
		return 0, fmt.Errorf("download filesystem layer: %w", err)
	}
	defer func() {
		resultErr = errors.Join(resultErr, fileio.Close(download, "filesystem layer"))
	}()
	compressed := io.TeeReader(download, received)
	decoder, err := zstd.NewReader(compressed, zstd.WithDecoderConcurrency(1))
	if err != nil {
		return 0, fmt.Errorf("open zstd filesystem layer: %w", err)
	}
	defer decoder.Close()
	target, err := os.OpenFile(diskPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, fileio.SharedFile)
	if err != nil {
		return 0, fmt.Errorf("create filesystem: %w", err)
	}
	defer func() {
		resultErr = errors.Join(resultErr, fileio.Close(target, "filesystem"))
	}()
	hash := sha256.New()
	written, err = io.Copy(io.MultiWriter(target, hash), io.LimitReader(decoder, a.diskSize+1))
	if err != nil {
		return 0, fmt.Errorf("decompress filesystem: %w", err)
	}
	if written != a.diskSize {
		return 0, fmt.Errorf("filesystem is %d bytes, expected %d", written, a.diskSize)
	}
	if actual := sha256Hash(hash.Sum(nil)); actual != a.diskDigest {
		return 0, fmt.Errorf("filesystem digest is %s, expected %s", actual, a.diskDigest)
	}
	if _, err := io.Copy(io.Discard, compressed); err != nil {
		return 0, fmt.Errorf("verify filesystem layer: %w", err)
	}
	return written, nil
}

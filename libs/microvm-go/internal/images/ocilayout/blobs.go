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

package ocilayout

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/remote/transport"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
	"github.com/snapflowio/microvm-go/internal/transfer"
	"github.com/snapflowio/tunnel-go/reconnect"
	"golang.org/x/sync/errgroup"
)

const (
	blobDirectory     = "blobs"
	ociLayersInFlight = 4
)

func (c *Cache) writeImageBlobs(ctx context.Context, image v1.Image) error {
	layers, err := image.Layers()
	if err != nil {
		return fmt.Errorf("read image layers: %w", err)
	}
	group, groupContext := errgroup.WithContext(ctx)
	group.SetLimit(ociLayersInFlight)
	for _, layer := range layers {
		group.Go(func() error {
			return c.writeLayerBlob(groupContext, layer)
		})
	}
	if err := group.Wait(); err != nil {
		return err
	}
	manifest, err := image.Manifest()
	if err != nil {
		return fmt.Errorf("read image manifest: %w", err)
	}
	config, err := image.RawConfigFile()
	if err != nil {
		return fmt.Errorf("read image config: %w", err)
	}
	if err := c.writeBlob(manifest.Config.Digest, io.NopCloser(bytes.NewReader(config))); err != nil {
		return fmt.Errorf("store image config: %w", err)
	}
	rawManifest, err := image.RawManifest()
	if err != nil {
		return fmt.Errorf("read raw image manifest: %w", err)
	}
	blob, err := image.Digest()
	if err != nil {
		return fmt.Errorf("read image digest: %w", err)
	}
	if err := c.writeBlob(blob, io.NopCloser(bytes.NewReader(rawManifest))); err != nil {
		return fmt.Errorf("store image manifest: %w", err)
	}
	return nil
}

func (c *Cache) writeLayerBlob(ctx context.Context, layer v1.Layer) error {
	if err := ctx.Err(); err != nil {
		return err
	}
	blob, err := layer.Digest()
	if err != nil {
		return fmt.Errorf("read layer digest: %w", err)
	}
	if c.HasBlob(blob) {
		return nil
	}
	var previous error
	_, err = transfer.Retry(ctx, func() (struct{}, error) {
		if previous != nil {
			c.logger.Warn("retrying interrupted image layer download", "digest", blob.String(), "error", previous)
		}
		previous = c.fetchLayerBlob(blob, layer)
		return struct{}{}, previous
	})
	return err
}

func (c *Cache) fetchLayerBlob(blob v1.Hash, layer v1.Layer) error {
	compressed, err := layer.Compressed()
	if err != nil {
		return registryRetryable(ociregistry.ClassifyRegistryError(fmt.Errorf("fetch layer %s: %w", blob, err)))
	}
	if err := c.writeBlob(blob, compressed); err != nil {
		return fmt.Errorf("store layer %s: %w", blob, err)
	}
	return nil
}

func registryRetryable(err error) error {
	var registryErr *transport.Error
	if errors.As(err, &registryErr) && !registryErr.Temporary() {
		return reconnect.Permanent(err)
	}
	return err
}

func (c *Cache) BlobPath(blob v1.Hash) string {
	return filepath.Join(string(c.path), blobDirectory, blob.Algorithm, blob.Hex)
}

func (c *Cache) HasBlob(blob v1.Hash) bool {
	info, err := os.Stat(c.BlobPath(blob))
	return err == nil && info.Mode().IsRegular()
}

func (c *Cache) writeBlob(blob v1.Hash, content io.ReadCloser) (resultErr error) {
	defer func() {
		if err := content.Close(); err != nil {
			resultErr = errors.Join(resultErr, fmt.Errorf("close blob source: %w", err))
		}
	}()
	if blob.Algorithm != digest.SHA256.String() {
		return reconnect.Permanent(fmt.Errorf("unsupported blob digest algorithm %q", blob.Algorithm))
	}
	target := c.BlobPath(blob)
	if err := os.MkdirAll(filepath.Dir(target), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create blob directory: %w", err)
	}
	temporary, err := os.CreateTemp(filepath.Join(string(c.path), ingestDirectory), blob.Hex+"-*")
	if err != nil {
		return fmt.Errorf("create temporary blob: %w", err)
	}
	temporaryPath := temporary.Name()
	defer func() {
		resultErr = errors.Join(resultErr, fileio.Remove(temporaryPath, "temporary blob"))
	}()
	hash := sha256.New()
	if _, err := io.Copy(io.MultiWriter(temporary, hash), content); err != nil {
		return errors.Join(fmt.Errorf("write blob: %w", err), fileio.Close(temporary, "temporary blob"))
	}
	if err := temporary.Sync(); err != nil {
		return errors.Join(fmt.Errorf("sync temporary blob: %w", err), fileio.Close(temporary, "temporary blob"))
	}
	if err := temporary.Close(); err != nil {
		return fmt.Errorf("close temporary blob: %w", err)
	}
	if actual := hex.EncodeToString(hash.Sum(nil)); actual != blob.Hex {
		return reconnect.Permanent(fmt.Errorf("blob digest is %s:%s, expected %s", digest.SHA256.String(), actual, blob))
	}
	if err := os.Rename(temporaryPath, target); err != nil {
		return fmt.Errorf("install blob: %w", err)
	}
	if err := fileio.SyncPaths(target); err != nil {
		return fmt.Errorf("commit blob: %w", err)
	}
	return nil
}

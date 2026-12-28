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
	"encoding/json"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"slices"
	"sync"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/empty"
	"github.com/google/go-containerregistry/pkg/v1/layout"
	"github.com/google/go-containerregistry/pkg/v1/match"
	"github.com/google/go-containerregistry/pkg/v1/partial"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
)

const (
	layoutReferenceAnnotation = "org.opencontainers.image.ref.name"
	ingestDirectory           = "ingest"
	layoutIndexFile           = "index.json"
)

type OCILayoutCache struct {
	path      layout.Path
	logger    *slog.Logger
	index     sync.RWMutex
	pendingMu sync.Mutex
	pending   map[v1.Hash]int
}

func NewOCILayoutCache(dir string, logger *slog.Logger) (*OCILayoutCache, error) {
	if err := os.MkdirAll(filepath.Join(dir, blobDirectory, digest.SHA256.String()), fileio.SharedDirectory); err != nil {
		return nil, fmt.Errorf("create OCI cache directory: %w", err)
	}
	ingest := filepath.Join(dir, ingestDirectory)
	if err := os.RemoveAll(ingest); err != nil {
		return nil, fmt.Errorf("remove interrupted OCI blob writes: %w", err)
	}
	if err := os.MkdirAll(ingest, fileio.SharedDirectory); err != nil {
		return nil, fmt.Errorf("create OCI ingest directory: %w", err)
	}
	path, err := layout.FromPath(dir)
	if err != nil {
		path, err = layout.Write(dir, empty.Index)
		if err != nil {
			return nil, fmt.Errorf("create OCI layout: %w", err)
		}
	}
	cache := &OCILayoutCache{path: path, logger: logger, pending: make(map[v1.Hash]int)}
	if _, err := cache.indexManifest(); err != nil {
		logger.Warn("resetting the unreadable OCI layout index; the image cache is rebuilt on demand", "path", dir, "error", err)
		if err := cache.resetIndex(); err != nil {
			return nil, err
		}
	}
	return cache, nil
}

func (c *OCILayoutCache) indexManifest() (*v1.IndexManifest, error) {
	index, err := c.path.ImageIndex()
	if err != nil {
		return nil, fmt.Errorf("read OCI index: %w", err)
	}
	manifest, err := index.IndexManifest()
	if err != nil {
		return nil, fmt.Errorf("read OCI index manifest: %w", err)
	}
	return manifest, nil
}

func (c *OCILayoutCache) resetIndex() error {
	manifest, err := empty.Index.IndexManifest()
	if err != nil {
		return fmt.Errorf("build empty OCI index: %w", err)
	}
	return c.writeIndex(manifest)
}

func (c *OCILayoutCache) writeIndex(manifest *v1.IndexManifest) error {
	data, err := json.Marshal(manifest)
	if err != nil {
		return fmt.Errorf("encode OCI index: %w", err)
	}
	path := filepath.Join(string(c.path), layoutIndexFile)
	if err := fileio.WriteAtomic(path, data, fileio.SharedFile); err != nil {
		return fmt.Errorf("write OCI index: %w", err)
	}
	if err := fileio.SyncParent(path); err != nil {
		return fmt.Errorf("sync OCI index: %w", err)
	}
	return nil
}

func (c *OCILayoutCache) missingBytes(image v1.Image, layoutTag string) (int64, error) {
	if _, err := c.Image(layoutTag); err == nil {
		return 0, nil
	}
	manifest, err := image.Manifest()
	if err != nil {
		return 0, fmt.Errorf("read image manifest: %w", err)
	}
	seen := make(map[v1.Hash]struct{}, len(manifest.Layers))
	var missing int64
	for _, layer := range manifest.Layers {
		if _, counted := seen[layer.Digest]; counted || c.hasBlob(layer.Digest) {
			continue
		}
		seen[layer.Digest] = struct{}{}
		missing += layer.Size
	}
	return missing, nil
}

func (c *OCILayoutCache) PullImage(ctx context.Context, image v1.Image, layoutTag string) error {
	if _, err := c.Image(layoutTag); err == nil {
		return nil
	}
	blobs, err := imageBlobDigests(image)
	if err != nil {
		return err
	}
	defer c.holdBlobs(blobs)()
	if err := c.writeImageBlobs(ctx, image); err != nil {
		return err
	}
	descriptor, err := partial.Descriptor(image)
	if err != nil {
		return fmt.Errorf("describe image for OCI layout: %w", err)
	}
	descriptor.Annotations = map[string]string{layoutReferenceAnnotation: layoutTag}

	c.index.Lock()
	defer c.index.Unlock()
	if _, err := c.imageByTag(layoutTag); err == nil {
		return nil
	}
	manifest, err := c.indexManifest()
	if err != nil {
		return err
	}
	manifest.Manifests = append(manifest.Manifests, *descriptor)
	if err := c.writeIndex(manifest); err != nil {
		return fmt.Errorf("append image to OCI layout: %w", err)
	}
	return nil
}

func (c *OCILayoutCache) holdBlobs(blobs []v1.Hash) func() {
	c.pendingMu.Lock()
	defer c.pendingMu.Unlock()
	for _, blob := range blobs {
		c.pending[blob]++
	}
	return func() {
		c.pendingMu.Lock()
		defer c.pendingMu.Unlock()
		for _, blob := range blobs {
			c.pending[blob]--
			if c.pending[blob] == 0 {
				delete(c.pending, blob)
			}
		}
	}
}

func (c *OCILayoutCache) Remove(layoutTag string) error {
	return c.removeEntries(match.Annotation(layoutReferenceAnnotation, layoutTag))
}

func (c *OCILayoutCache) Retain(keep func(layoutTag string) bool) error {
	return c.removeEntries(func(descriptor v1.Descriptor) bool {
		return !keep(descriptor.Annotations[layoutReferenceAnnotation])
	})
}

func (c *OCILayoutCache) removeEntries(matcher match.Matcher) error {
	c.index.Lock()
	defer c.index.Unlock()
	manifest, err := c.indexManifest()
	if err != nil {
		return err
	}
	remaining := len(manifest.Manifests)
	manifest.Manifests = slices.DeleteFunc(manifest.Manifests, matcher)
	if len(manifest.Manifests) != remaining {
		if err := c.writeIndex(manifest); err != nil {
			return fmt.Errorf("remove OCI layout entries: %w", err)
		}
	}
	referenced, err := c.referencedBlobs()
	if err != nil {
		return fmt.Errorf("find referenced OCI layout blobs: %w", err)
	}
	return c.removeUnreferencedBlobs(referenced)
}

func (c *OCILayoutCache) blobsByTag() (map[string][]string, error) {
	c.index.RLock()
	defer c.index.RUnlock()
	manifest, err := c.indexManifest()
	if err != nil {
		return nil, err
	}
	blobs := make(map[string][]string, len(manifest.Manifests))
	for _, descriptor := range manifest.Manifests {
		image, err := c.path.Image(descriptor.Digest)
		if err != nil {
			return nil, fmt.Errorf("read OCI layout image %s: %w", descriptor.Digest, err)
		}
		digests, err := imageBlobDigests(image)
		if err != nil {
			return nil, err
		}
		tag := descriptor.Annotations[layoutReferenceAnnotation]
		for _, blob := range digests {
			blobs[tag] = append(blobs[tag], c.blobPath(blob))
		}
	}
	return blobs, nil
}

func (c *OCILayoutCache) referencedBlobs() (map[v1.Hash]struct{}, error) {
	manifest, err := c.indexManifest()
	if err != nil {
		return nil, err
	}
	referenced := make(map[v1.Hash]struct{})
	for _, descriptor := range manifest.Manifests {
		image, err := c.path.Image(descriptor.Digest)
		if err != nil {
			return nil, fmt.Errorf("read OCI layout image %s: %w", descriptor.Digest, err)
		}
		blobs, err := imageBlobDigests(image)
		if err != nil {
			return nil, err
		}
		for _, blob := range blobs {
			referenced[blob] = struct{}{}
		}
	}
	return referenced, nil
}

func (c *OCILayoutCache) removeUnreferencedBlobs(referenced map[v1.Hash]struct{}) error {
	entries, err := os.ReadDir(filepath.Join(string(c.path), blobDirectory, digest.SHA256.String()))
	if err != nil {
		return fmt.Errorf("list OCI layout blobs: %w", err)
	}
	for _, entry := range entries {
		if !entry.Type().IsRegular() || !digestDirectoryPattern.MatchString(entry.Name()) {
			continue
		}
		blob := v1.Hash{Algorithm: digest.SHA256.String(), Hex: entry.Name()}
		if _, kept := referenced[blob]; kept {
			continue
		}
		if err := c.removeUnlessPending(blob); err != nil {
			return err
		}
	}
	return nil
}

func (c *OCILayoutCache) removeUnlessPending(blob v1.Hash) error {
	c.pendingMu.Lock()
	defer c.pendingMu.Unlock()
	if c.pending[blob] > 0 {
		return nil
	}
	return fileio.Remove(c.blobPath(blob), "OCI layout blob "+blob.String())
}

func imageBlobDigests(image v1.Image) ([]v1.Hash, error) {
	imageDigest, err := image.Digest()
	if err != nil {
		return nil, fmt.Errorf("read image digest: %w", err)
	}
	manifest, err := image.Manifest()
	if err != nil {
		return nil, fmt.Errorf("read image manifest: %w", err)
	}
	blobs := []v1.Hash{imageDigest, manifest.Config.Digest}
	for _, layer := range manifest.Layers {
		blobs = append(blobs, layer.Digest)
	}
	return blobs, nil
}

func (c *OCILayoutCache) Image(layoutTag string) (v1.Image, error) {
	c.index.RLock()
	defer c.index.RUnlock()
	return c.imageByTag(layoutTag)
}

func (c *OCILayoutCache) imageByTag(layoutTag string) (v1.Image, error) {
	manifest, err := c.indexManifest()
	if err != nil {
		return nil, err
	}
	for _, descriptor := range manifest.Manifests {
		if descriptor.Annotations[layoutReferenceAnnotation] == layoutTag {
			return c.path.Image(descriptor.Digest)
		}
	}
	return nil, fmt.Errorf("image %s is not present in OCI layout: %w", layoutTag, os.ErrNotExist)
}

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

package imagecache

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"

	gcr "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/empty"
	"github.com/google/go-containerregistry/pkg/v1/layout"
	"github.com/google/go-containerregistry/pkg/v1/match"
	"github.com/google/go-containerregistry/pkg/v1/partial"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/internal/resourcecleanup"
)

const (
	layoutReferenceAnnotation = "org.opencontainers.image.ref.name"
	ingestDirectory           = "ingest"
	legacyTemporaryBlobPrefix = "."
)

type OCILayoutCache struct {
	path      layout.Path
	index     sync.RWMutex
	pendingMu sync.Mutex
	pending   map[gcr.Hash]int
}

func NewOCILayoutCache(dir string) (*OCILayoutCache, error) {
	if err := os.MkdirAll(filepath.Join(dir, blobDirectory, sha256Algorithm), filemode.SharedDirectory); err != nil {
		return nil, fmt.Errorf("create OCI cache directory: %w", err)
	}
	ingest := filepath.Join(dir, ingestDirectory)
	if err := os.RemoveAll(ingest); err != nil {
		return nil, fmt.Errorf("remove interrupted OCI blob writes: %w", err)
	}
	if err := os.MkdirAll(ingest, filemode.SharedDirectory); err != nil {
		return nil, fmt.Errorf("create OCI ingest directory: %w", err)
	}
	path, err := layout.FromPath(dir)
	if err != nil {
		path, err = layout.Write(dir, empty.Index)
		if err != nil {
			return nil, fmt.Errorf("create OCI layout: %w", err)
		}
	}
	return &OCILayoutCache{path: path, pending: make(map[gcr.Hash]int)}, nil
}

func (c *OCILayoutCache) PullImage(ctx context.Context, image gcr.Image, layoutTag string) error {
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
	if err := c.path.AppendDescriptor(*descriptor); err != nil {
		return fmt.Errorf("append image to OCI layout: %w", err)
	}
	return nil
}

func (c *OCILayoutCache) holdBlobs(blobs []gcr.Hash) func() {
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
	return c.removeEntries(func(descriptor gcr.Descriptor) bool {
		return !keep(descriptor.Annotations[layoutReferenceAnnotation])
	})
}

func (c *OCILayoutCache) removeEntries(matcher match.Matcher) error {
	c.index.Lock()
	defer c.index.Unlock()
	if err := c.path.RemoveDescriptors(matcher); err != nil {
		return fmt.Errorf("remove OCI layout entries: %w", err)
	}
	referenced, err := c.referencedBlobs()
	if err != nil {
		return fmt.Errorf("find referenced OCI layout blobs: %w", err)
	}
	return c.removeUnreferencedBlobs(referenced)
}

func (c *OCILayoutCache) referencedBlobs() (map[gcr.Hash]struct{}, error) {
	index, err := c.path.ImageIndex()
	if err != nil {
		return nil, fmt.Errorf("read OCI index: %w", err)
	}
	manifest, err := index.IndexManifest()
	if err != nil {
		return nil, fmt.Errorf("read OCI index manifest: %w", err)
	}
	referenced := make(map[gcr.Hash]struct{})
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

func (c *OCILayoutCache) removeUnreferencedBlobs(referenced map[gcr.Hash]struct{}) error {
	entries, err := os.ReadDir(filepath.Join(string(c.path), blobDirectory, sha256Algorithm))
	if err != nil {
		return fmt.Errorf("list OCI layout blobs: %w", err)
	}
	for _, entry := range entries {
		if !entry.Type().IsRegular() {
			continue
		}
		blob := gcr.Hash{Algorithm: sha256Algorithm, Hex: entry.Name()}
		if _, kept := referenced[blob]; kept {
			continue
		}
		switch {
		case digestDirectoryPattern.MatchString(entry.Name()):
			if err := c.removeUnlessPending(blob); err != nil {
				return err
			}
		case strings.HasPrefix(entry.Name(), legacyTemporaryBlobPrefix):
			if err := resourcecleanup.Remove(c.blobPath(blob), "interrupted OCI blob write "+entry.Name()); err != nil {
				return err
			}
		}
	}
	return nil
}

func (c *OCILayoutCache) removeUnlessPending(blob gcr.Hash) error {
	c.pendingMu.Lock()
	defer c.pendingMu.Unlock()
	if c.pending[blob] > 0 {
		return nil
	}
	return resourcecleanup.Remove(c.blobPath(blob), "OCI layout blob "+blob.String())
}

func imageBlobDigests(image gcr.Image) ([]gcr.Hash, error) {
	digest, err := image.Digest()
	if err != nil {
		return nil, fmt.Errorf("read image digest: %w", err)
	}
	manifest, err := image.Manifest()
	if err != nil {
		return nil, fmt.Errorf("read image manifest: %w", err)
	}
	blobs := []gcr.Hash{digest, manifest.Config.Digest}
	for _, layer := range manifest.Layers {
		blobs = append(blobs, layer.Digest)
	}
	return blobs, nil
}

func (c *OCILayoutCache) Image(layoutTag string) (gcr.Image, error) {
	c.index.RLock()
	defer c.index.RUnlock()
	return c.imageByTag(layoutTag)
}

func (c *OCILayoutCache) imageByTag(layoutTag string) (gcr.Image, error) {
	index, err := c.path.ImageIndex()
	if err != nil {
		return nil, fmt.Errorf("read OCI index: %w", err)
	}
	manifest, err := index.IndexManifest()
	if err != nil {
		return nil, fmt.Errorf("read OCI index manifest: %w", err)
	}
	for _, descriptor := range manifest.Manifests {
		if descriptor.Annotations[layoutReferenceAnnotation] == layoutTag {
			return c.path.Image(descriptor.Digest)
		}
	}
	return nil, fmt.Errorf("image %s is not present in OCI layout: %w", layoutTag, os.ErrNotExist)
}

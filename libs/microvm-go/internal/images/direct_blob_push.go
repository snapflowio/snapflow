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
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"

	"github.com/google/go-containerregistry/pkg/name"
	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/google/go-containerregistry/pkg/v1/partial"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/fs/scratch"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
	"golang.org/x/sync/errgroup"
)

const (
	directBlobUploadsInFlight = 8
	directBlobSpoolOwner      = "push"
)

type CompressedFileLayer interface {
	v1.Layer
	CompressedPath() string
}

func (s *Store) pushBlobsDirect(
	ctx context.Context,
	image v1.Image,
	ref name.Reference,
	registry *microvm.Registry,
	transport http.RoundTripper,
) (returnErr error) {
	if registry == nil || registry.Username == "" || registry.Password == "" {
		return ociregistry.ErrDirectBlobUnavailable
	}
	endpoint, err := url.Parse(registry.URL)
	if err != nil {
		return fmt.Errorf("parse registry URL: %w", err)
	}
	client := ociregistry.DirectBlobClient{
		Client:   &http.Client{Transport: transport, CheckRedirect: refuseRedirect},
		Base:     &url.URL{Scheme: endpoint.Scheme, Host: endpoint.Host},
		Registry: registry,
		Uploader: s.uploader,
	}
	layers, err := image.Layers()
	if err != nil {
		return fmt.Errorf("read image layers: %w", err)
	}
	config, err := partial.ConfigLayer(image)
	if err != nil {
		return fmt.Errorf("read image config: %w", err)
	}
	blobs := append(slices.Clone(layers), config)
	spool, err := s.scratch.Open(ctx, directBlobSpoolOwner, 0)
	if err != nil {
		return err
	}
	defer func() { returnErr = errors.Join(returnErr, spool.Close()) }()
	group, groupCtx := errgroup.WithContext(ctx)
	group.SetLimit(directBlobUploadsInFlight)
	seen := make(map[v1.Hash]struct{}, len(blobs))
	for _, layer := range blobs {
		digest, err := layer.Digest()
		if err != nil {
			return errors.Join(fmt.Errorf("read layer digest: %w", err), group.Wait())
		}
		if _, exists := seen[digest]; exists {
			continue
		}
		seen[digest] = struct{}{}
		group.Go(func() error {
			return s.pushLayerDirect(groupCtx, client, ref.Context().RepositoryStr(), layer, digest, spool)
		})
	}
	return group.Wait()
}

func (s *Store) pushLayerDirect(ctx context.Context, client ociregistry.DirectBlobClient, repository string, layer v1.Layer, digest v1.Hash, spool *scratch.Workspace) error {
	mediaType, err := layer.MediaType()
	if err != nil {
		return fmt.Errorf("read layer %s media type: %w", digest, err)
	}
	if !mediaType.IsDistributable() {
		return nil
	}
	size, err := layer.Size()
	if err != nil {
		return fmt.Errorf("read layer %s size: %w", digest, err)
	}
	return client.Push(ctx, repository, digest, size, func() (string, error) {
		return s.layerFile(ctx, layer, digest, size, spool)
	})
}

func (s *Store) layerFile(ctx context.Context, layer v1.Layer, digest v1.Hash, size int64, spool *scratch.Workspace) (_ string, returnErr error) {
	if s.layout.HasBlob(digest) {
		return s.layout.BlobPath(digest), nil
	}
	if local, ok := layer.(CompressedFileLayer); ok {
		return local.CompressedPath(), nil
	}
	if err := spool.Claim(ctx, size); err != nil {
		return "", fmt.Errorf("spool layer %s: %w", digest, err)
	}
	compressed, err := layer.Compressed()
	if err != nil {
		return "", fmt.Errorf("open layer %s: %w", digest, err)
	}
	defer func() {
		returnErr = errors.Join(returnErr, fileio.Close(compressed, "layer "+digest.String()))
	}()
	path := filepath.Join(spool.Path(), digest.Hex)
	file, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, fileio.PrivateFile)
	if err != nil {
		return "", fmt.Errorf("create layer %s spool: %w", digest, err)
	}
	_, copyErr := io.Copy(file, compressed)
	if err := errors.Join(copyErr, fileio.Close(file, "layer "+digest.String()+" spool")); err != nil {
		return "", fmt.Errorf("spool layer %s: %w", digest, err)
	}
	return path, nil
}

func refuseRedirect(*http.Request, []*http.Request) error {
	return http.ErrUseLastResponse
}

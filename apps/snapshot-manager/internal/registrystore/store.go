// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package registrystore

import (
	"context"
	"errors"
	"fmt"
	"path"

	"github.com/distribution/distribution/v3"
	"github.com/distribution/distribution/v3/configuration"
	"github.com/distribution/distribution/v3/registry/storage"
	"github.com/distribution/distribution/v3/registry/storage/driver"
	"github.com/distribution/distribution/v3/registry/storage/driver/factory"
	"github.com/distribution/reference"
	"github.com/opencontainers/go-digest"
)

const (
	registryRoot     = "/docker/registry/v2"
	blobsRoot        = registryRoot + "/blobs"
	repositoriesRoot = registryRoot + "/repositories"
	blobDataFile     = "data"
	layerLinksDir    = "_layers"
	linkFile         = "link"
	blobShardLength  = 2
)

type Store struct {
	Driver    driver.StorageDriver
	Namespace distribution.Namespace
}

func Open(ctx context.Context, storageConfiguration configuration.Storage) (Store, error) {
	storageDriver, err := factory.Create(ctx, storageConfiguration.Type(), storageConfiguration.Parameters())
	if err != nil {
		return Store{}, fmt.Errorf("open registry storage: %w", err)
	}
	namespace, err := storage.NewRegistry(ctx, storageDriver, storage.EnableDelete)
	if err != nil {
		return Store{}, fmt.Errorf("open registry namespace: %w", err)
	}
	return Store{Driver: storageDriver, Namespace: namespace}, nil
}

func (opened Store) Empty(ctx context.Context) (bool, error) {
	_, err := opened.Driver.Stat(ctx, repositoriesRoot)
	if err == nil {
		return false, nil
	}
	if err := IgnoreMissing(err); err != nil {
		return false, fmt.Errorf("inspect registry repositories: %w", err)
	}
	return true, nil
}

func (opened Store) Repository(ctx context.Context, name string) (distribution.Repository, error) {
	named, err := reference.WithName(name)
	if err != nil {
		return nil, fmt.Errorf("parse repository %s: %w", name, err)
	}
	repository, err := opened.Namespace.Repository(ctx, named)
	if err != nil {
		return nil, fmt.Errorf("open repository %s: %w", name, err)
	}
	return repository, nil
}

func BlobDataPath(blob digest.Digest) string {
	encoded := blob.Encoded()
	return path.Join(blobsRoot, blob.Algorithm().String(), encoded[:blobShardLength], encoded, blobDataFile)
}

func LayerLinkPath(repository string, blob digest.Digest) string {
	return path.Join(repositoriesRoot, repository, layerLinksDir, blob.Algorithm().String(), blob.Encoded(), linkFile)
}

func IgnoreMissing(err error) error {
	if errors.As(err, &driver.PathNotFoundError{}) {
		return nil
	}
	return err
}

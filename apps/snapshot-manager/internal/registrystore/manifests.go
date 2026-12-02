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
	"time"

	"github.com/distribution/distribution/v3"
	storagedriver "github.com/distribution/distribution/v3/registry/storage/driver"
	"github.com/opencontainers/go-digest"
)

const (
	manifestRevisionsDir       = "_manifests/revisions"
	MaximumLockedPhaseDuration = 30 * time.Minute
)

type DigestSet map[digest.Digest]struct{}

func (set DigestSet) Has(blob digest.Digest) bool {
	_, present := set[blob]
	return present
}

func ManifestRevisionLinkPath(repository string, revision digest.Digest) string {
	return path.Join(repositoriesRoot, repository, manifestRevisionsDir, revision.Algorithm().String(), revision.Encoded(), linkFile)
}

func ModifiedAt(ctx context.Context, driver storagedriver.StorageDriver, target string) (time.Time, bool, error) {
	info, err := driver.Stat(ctx, target)
	var missing storagedriver.PathNotFoundError
	if errors.As(err, &missing) {
		return time.Time{}, false, nil
	}
	if err != nil {
		return time.Time{}, false, fmt.Errorf("inspect %s: %w", target, err)
	}
	return info.ModTime(), true, nil
}

func MarkManifest(ctx context.Context, manifests distribution.ManifestService, revision digest.Digest, referenced DigestSet) error {
	if referenced.Has(revision) {
		return nil
	}
	referenced[revision] = struct{}{}
	manifest, err := manifests.Get(ctx, revision)
	if err != nil {
		return fmt.Errorf("read manifest %s: %w", revision, err)
	}
	for _, descriptor := range manifest.References() {
		if referenced.Has(descriptor.Digest) {
			continue
		}
		child, err := manifests.Exists(ctx, descriptor.Digest)
		if err != nil {
			return fmt.Errorf("inspect reference %s of manifest %s: %w", descriptor.Digest, revision, err)
		}
		if child {
			if err := MarkManifest(ctx, manifests, descriptor.Digest, referenced); err != nil {
				return err
			}
			continue
		}
		referenced[descriptor.Digest] = struct{}{}
	}
	return nil
}

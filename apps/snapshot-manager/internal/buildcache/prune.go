// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package buildcache

import (
	"context"
	"fmt"
	"time"

	"github.com/distribution/distribution/v3"
	"github.com/distribution/distribution/v3/registry/storage"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

func pruneSupersededManifests(ctx context.Context, opened registrystore.Store, vacuum storage.Vacuum, caches []cacheEntry, cutoff time.Time) (int, error) {
	pruned := 0
	for _, cache := range caches {
		count, err := pruneCache(ctx, opened, vacuum, cache.repository, cutoff)
		pruned += count
		if err != nil {
			return pruned, fmt.Errorf("prune build cache %s: %w", cache.repository, err)
		}
	}
	return pruned, nil
}

func pruneCache(ctx context.Context, opened registrystore.Store, vacuum storage.Vacuum, name string, cutoff time.Time) (int, error) {
	repository, err := opened.Repository(ctx, name)
	if err != nil {
		return 0, err
	}
	live, err := currentReferences(ctx, repository)
	if err != nil || len(live) == 0 {
		return 0, err
	}
	retagged, exists, err := registrystore.ModifiedAt(ctx, opened.Driver, registrystore.TagLinkPath(name, cacheTag))
	if err != nil || !exists || retagged.After(cutoff) {
		return 0, err
	}
	superseded, err := supersededRevisions(ctx, opened, repository, name, live, cutoff)
	if err != nil {
		return 0, err
	}
	for index, revision := range superseded {
		if err := vacuum.RemoveManifest(name, revision, []string{cacheTag}); err != nil {
			return index, fmt.Errorf("remove manifest %s: %w", revision, err)
		}
	}
	return len(superseded), nil
}

func supersededRevisions(
	ctx context.Context,
	opened registrystore.Store,
	repository distribution.Repository,
	name string,
	live registrystore.DigestSet,
	cutoff time.Time,
) ([]digest.Digest, error) {
	manifests, err := repository.Manifests(ctx)
	if err != nil {
		return nil, fmt.Errorf("open manifests: %w", err)
	}
	revisions, ok := manifests.(distribution.ManifestEnumerator)
	if !ok {
		return nil, fmt.Errorf("repository %s cannot enumerate its manifests", name)
	}
	var superseded []digest.Digest
	err = revisions.Enumerate(ctx, func(revision digest.Digest) error {
		if live.Has(revision) {
			return nil
		}
		modified, exists, err := registrystore.ModifiedAt(ctx, opened.Driver, registrystore.ManifestRevisionLinkPath(name, revision))
		if err != nil || !exists || modified.After(cutoff) {
			return err
		}
		superseded = append(superseded, revision)
		return nil
	})
	if err := registrystore.IgnoreMissing(err); err != nil {
		return nil, fmt.Errorf("list manifests: %w", err)
	}
	return superseded, nil
}

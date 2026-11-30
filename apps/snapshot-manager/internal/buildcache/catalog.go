// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package buildcache

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"time"

	"github.com/distribution/distribution/v3"
	storagedriver "github.com/distribution/distribution/v3/registry/storage/driver"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

type cacheEntry struct {
	organization string
	repository   string
	lastUsed     time.Time
	blobs        map[digest.Digest]int64
}

func cacheOrganization(repository string) (string, bool) {
	segments := strings.Split(repository, "/")
	if len(segments) != repositoryNameDepth || segments[0] != namespaceRoot || segments[2] != cacheRepository {
		return "", false
	}
	return segments[1], segments[1] != "" && segments[3] != ""
}

func listCaches(ctx context.Context, opened registrystore.Store) ([]cacheEntry, error) {
	enumerator, ok := opened.Namespace.(distribution.RepositoryEnumerator)
	if !ok {
		return nil, errors.New("build cache storage cannot enumerate repositories")
	}
	var caches []cacheEntry
	err := enumerator.Enumerate(ctx, func(name string) error {
		organization, isCache := cacheOrganization(name)
		if !isCache {
			return nil
		}
		lastUsed, err := cacheLastUsed(ctx, opened.Driver, name)
		if err != nil {
			return err
		}
		blobs, err := cacheBlobs(ctx, opened, name)
		if err != nil {
			return err
		}
		caches = append(caches, cacheEntry{organization: organization, repository: name, lastUsed: lastUsed, blobs: blobs})
		return nil
	})
	if err != nil {
		return nil, fmt.Errorf("list build caches: %w", err)
	}
	return caches, nil
}

func cacheLastUsed(ctx context.Context, driver storagedriver.StorageDriver, repository string) (time.Time, error) {
	modified, _, err := registrystore.ModifiedAt(ctx, driver, registrystore.TagLinkPath(repository, cacheTag))
	if err != nil {
		return time.Time{}, fmt.Errorf("inspect build cache %s: %w", repository, err)
	}
	return modified, nil
}

func currentReferences(ctx context.Context, repository distribution.Repository) (registrystore.DigestSet, error) {
	referenced := make(registrystore.DigestSet)
	current, err := repository.Tags(ctx).Get(ctx, cacheTag)
	var unknownTag distribution.ErrTagUnknown
	if errors.As(err, &unknownTag) {
		return referenced, nil
	}
	if err != nil {
		return nil, fmt.Errorf("resolve the %s tag: %w", cacheTag, err)
	}
	manifests, err := repository.Manifests(ctx)
	if err != nil {
		return nil, fmt.Errorf("open manifests: %w", err)
	}
	if err := registrystore.MarkManifest(ctx, manifests, current.Digest, referenced); err != nil {
		return nil, err
	}
	return referenced, nil
}

func cacheBlobs(ctx context.Context, opened registrystore.Store, name string) (map[digest.Digest]int64, error) {
	repository, err := opened.Repository(ctx, name)
	if err != nil {
		return nil, err
	}
	referenced, err := currentReferences(ctx, repository)
	if err != nil {
		return nil, fmt.Errorf("measure build cache %s: %w", name, err)
	}
	sizes := make(map[digest.Digest]int64, len(referenced))
	for blob := range referenced {
		descriptor, err := opened.Namespace.BlobStatter().Stat(ctx, blob)
		if errors.Is(err, distribution.ErrBlobUnknown) {
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("measure build cache %s: %w", name, err)
		}
		sizes[blob] = descriptor.Size
	}
	return sizes, nil
}

func evictionCandidates(caches []cacheEntry, now time.Time) []cacheEntry {
	byOrganization := make(map[string][]cacheEntry)
	for _, cache := range caches {
		byOrganization[cache.organization] = append(byOrganization[cache.organization], cache)
	}
	var candidates []cacheEntry
	for _, organizationCaches := range byOrganization {
		candidates = append(candidates, organizationCandidates(organizationCaches, now)...)
	}
	return candidates
}

func organizationCandidates(caches []cacheEntry, now time.Time) []cacheEntry {
	sort.Slice(caches, func(left, right int) bool {
		return caches[left].lastUsed.After(caches[right].lastUsed)
	})
	retained := make(registrystore.DigestSet)
	retainedBytes := int64(0)
	var candidates []cacheEntry
	for index, cache := range caches {
		if now.Sub(cache.lastUsed) > IdleRetention {
			candidates = append(candidates, cache)
			continue
		}
		added := unretainedBytes(cache.blobs, retained)
		if index > 0 && retainedBytes+added > OrganizationBudgetBytes {
			candidates = append(candidates, cache)
			continue
		}
		for blob := range cache.blobs {
			retained[blob] = struct{}{}
		}
		retainedBytes += added
	}
	return candidates
}

func unretainedBytes(blobs map[digest.Digest]int64, retained registrystore.DigestSet) int64 {
	added := int64(0)
	for blob, size := range blobs {
		if _, counted := retained[blob]; !counted {
			added += size
		}
	}
	return added
}

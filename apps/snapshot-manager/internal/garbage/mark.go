// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package garbage

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/distribution/distribution/v3"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

type layerLink struct {
	repository string
	blob       digest.Digest
}

type marks struct {
	blobs      registrystore.DigestSet
	staleLinks []layerLink
}

func mark(ctx context.Context, opened registrystore.Store, cutoff time.Time) (marks, error) {
	enumerator, ok := opened.Namespace.(distribution.RepositoryEnumerator)
	if !ok {
		return marks{}, errors.New("registry storage cannot enumerate repositories")
	}
	marked := marks{blobs: make(registrystore.DigestSet)}
	err := enumerator.Enumerate(ctx, func(name string) error {
		return marked.markRepository(ctx, opened, name, cutoff)
	})
	if err != nil {
		return marks{}, fmt.Errorf("mark referenced blobs: %w", err)
	}
	return marked, nil
}

func (marked *marks) markRepository(ctx context.Context, opened registrystore.Store, name string, cutoff time.Time) error {
	repository, err := opened.Repository(ctx, name)
	if err != nil {
		return err
	}
	referenced, err := manifestReferences(ctx, repository, name)
	if err != nil {
		return err
	}
	for blob := range referenced {
		marked.blobs[blob] = struct{}{}
	}
	links, ok := repository.Blobs(ctx).(distribution.BlobEnumerator)
	if !ok {
		return fmt.Errorf("repository %s cannot enumerate its layer links", name)
	}
	err = links.Enumerate(ctx, func(blob digest.Digest) error {
		if referenced.Has(blob) {
			return nil
		}
		modified, exists, err := registrystore.ModifiedAt(ctx, opened.Driver, registrystore.LayerLinkPath(name, blob))
		if err != nil || !exists {
			return err
		}
		if modified.After(cutoff) {
			marked.blobs[blob] = struct{}{}
			return nil
		}
		marked.staleLinks = append(marked.staleLinks, layerLink{repository: name, blob: blob})
		return nil
	})
	if err := registrystore.IgnoreMissing(err); err != nil {
		return fmt.Errorf("mark layer links of %s: %w", name, err)
	}
	return nil
}

func manifestReferences(ctx context.Context, repository distribution.Repository, name string) (registrystore.DigestSet, error) {
	manifests, err := repository.Manifests(ctx)
	if err != nil {
		return nil, fmt.Errorf("open manifests of %s: %w", name, err)
	}
	revisions, ok := manifests.(distribution.ManifestEnumerator)
	if !ok {
		return nil, fmt.Errorf("repository %s cannot enumerate its manifests", name)
	}
	referenced := make(registrystore.DigestSet)
	err = revisions.Enumerate(ctx, func(revision digest.Digest) error {
		err := registrystore.MarkManifest(ctx, manifests, revision, referenced)
		var unknown distribution.ErrManifestUnknownRevision
		if errors.As(err, &unknown) && unknown.Revision == revision {
			return nil
		}
		return err
	})
	if err := registrystore.IgnoreMissing(err); err != nil {
		return nil, fmt.Errorf("mark manifests of %s: %w", name, err)
	}
	return referenced, nil
}

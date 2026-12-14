// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package garbage

import (
	"context"
	"fmt"
	"time"

	"github.com/distribution/distribution/v3/registry/storage"
	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/snapshot-manager/internal/registrystore"
)

type orphan struct {
	blob digest.Digest
	size int64
}

func removeLayerLinks(ctx context.Context, opened registrystore.Store, links []layerLink) (int, error) {
	vacuum := storage.NewVacuum(ctx, opened.Driver)
	for index, link := range links {
		if err := registrystore.IgnoreMissing(vacuum.RemoveLayer(link.repository, link.blob)); err != nil {
			return index, fmt.Errorf("remove layer link %s of %s: %w", link.blob, link.repository, err)
		}
	}
	return len(links), nil
}

func sweepBlobs(ctx context.Context, opened registrystore.Store, referenced registrystore.DigestSet, cutoff time.Time) (int, int64, error) {
	orphans, err := findOrphans(ctx, opened, referenced, cutoff)
	if err != nil {
		return 0, 0, err
	}
	vacuum := storage.NewVacuum(ctx, opened.Driver)
	freed := int64(0)
	for index, candidate := range orphans {
		if err := registrystore.IgnoreMissing(vacuum.RemoveBlob(candidate.blob.String())); err != nil {
			return index, freed, fmt.Errorf("remove orphaned blob %s: %w", candidate.blob, err)
		}
		freed += candidate.size
	}
	return len(orphans), freed, nil
}

func findOrphans(ctx context.Context, opened registrystore.Store, referenced registrystore.DigestSet, cutoff time.Time) ([]orphan, error) {
	var orphans []orphan
	err := opened.Namespace.Blobs().Enumerate(ctx, func(blob digest.Digest) error {
		if referenced.Has(blob) {
			return nil
		}
		info, err := opened.Driver.Stat(ctx, registrystore.BlobDataPath(blob))
		if registrystore.IgnoreMissing(err) != nil {
			return fmt.Errorf("inspect blob %s: %w", blob, err)
		}
		if err != nil || info.ModTime().After(cutoff) {
			return nil
		}
		orphans = append(orphans, orphan{blob: blob, size: info.Size()})
		return nil
	})
	if err := registrystore.IgnoreMissing(err); err != nil {
		return nil, fmt.Errorf("enumerate registry blobs: %w", err)
	}
	return orphans, nil
}

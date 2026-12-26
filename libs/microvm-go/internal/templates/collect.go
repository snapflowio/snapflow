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

package templates

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"sort"
	"time"

	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
	"github.com/snapflowio/microvm-go/internal/instancestore"
)

const (
	reasonUnreadable   = "unreadable"
	reasonInvalid      = "invalid"
	reasonSuperseded   = "superseded"
	reasonReleased     = "released"
	reasonExpired      = "expired"
	reasonOverLimit    = "over_limit"
	reasonDiskPressure = "disk_pressure"
)

type eviction struct {
	seeds   []string
	settled []string
	errors  []error
}

func (e *eviction) fail(err error) {
	e.errors = append(e.errors, err)
}

func (c *Cache) collectionInterval() time.Duration {
	return min(maximumCollectionInterval, c.maxUnusedAge/collectionsPerUnusedAge)
}

func (c *Cache) requestCollection() {
	select {
	case c.collections <- struct{}{}:
	default:
	}
}

func (c *Cache) Collect(ctx context.Context) error {
	superseded, supersessionErr := c.supersededKeys(ctx)
	view := c.retentionView()
	c.mu.Lock()
	planned := c.planCollectionLocked(view, superseded, time.Now().UTC())
	c.mu.Unlock()
	return c.finish(ctx, planned, supersessionErr)
}

func (c *Cache) evictLeastRecentlyUsed(ctx context.Context, policy evictionPolicy) (diskusage.Reclaimed, bool, error) {
	if err := ctx.Err(); err != nil {
		return diskusage.Reclaimed{}, false, err
	}
	view := c.retentionView()
	if policy.keepRetained && !view.synced {
		return diskusage.Reclaimed{}, false, nil
	}
	c.mu.Lock()
	planned := eviction{}
	templates, _, err := c.listStoredLocked()
	if err != nil {
		c.mu.Unlock()
		return diskusage.Reclaimed{}, false, err
	}
	c.sortCollectionOrder(templates, view, time.Now().UTC())
	reclaimed := diskusage.Reclaimed{Kind: diskusage.ReclaimedTemplate}
	for _, candidate := range templates {
		if slices.Contains(policy.protectedKeyIDs, candidate.keyID) ||
			policy.keepRetained && view.retains(candidate.keyID) ||
			policy.spares(candidate.manifest.lastUsed()) || policy.spares(candidate.manifest.CreatedAt) {
			continue
		}
		bytes := c.templateBytes(candidate)
		if c.evictLocked(&planned, candidate, reasonDiskPressure) {
			reclaimed.Item, reclaimed.Bytes = candidate.keyID, bytes
			break
		}
	}
	c.mu.Unlock()
	return reclaimed, len(planned.seeds) > 0, c.finish(ctx, planned, nil)
}

func (c *Cache) templateBytes(candidate storedTemplate) int64 {
	var total int64
	for _, tree := range []string{c.paths.SystemTemplate(candidate.keyID), c.paths.InstanceDir(candidate.manifest.SeedID)} {
		bytes, err := diskusage.TreeAllocatedBytes(tree)
		if err != nil {
			c.logger.Warn("could not measure a runtime template", "template_key", candidate.keyID, "path", tree, "error", err)
			continue
		}
		total += bytes
	}
	return total
}

func (c *Cache) finish(ctx context.Context, planned eviction, causes ...error) error {
	reclaimErr := c.reclaim(ctx, planned.seeds)
	c.settleReleased(planned.settled)
	return errors.Join(append(append(planned.errors, causes...), reclaimErr)...)
}

func (c *Cache) supersededKeys(ctx context.Context) (map[string]struct{}, error) {
	c.mu.RLock()
	templates, _, err := c.listStoredLocked()
	c.mu.RUnlock()
	if err != nil {
		return nil, err
	}
	superseded := make(map[string]struct{})
	var identifyErrors []error
	for _, stored := range templates {
		if err := ctx.Err(); err != nil {
			return superseded, err
		}
		current, err := c.currentKeyID(ctx, stored)
		if err != nil {
			identifyErrors = append(identifyErrors, fmt.Errorf("identify the current runtime template for %s: %w", stored.keyID, err))
			continue
		}
		if current != stored.keyID {
			superseded[stored.keyID] = struct{}{}
		}
	}
	return superseded, errors.Join(identifyErrors...)
}

func (c *Cache) currentKeyID(ctx context.Context, stored storedTemplate) (string, error) {
	metadata, err := instancestore.Read(c.paths, stored.manifest.SeedID)
	if errors.Is(err, os.ErrNotExist) {
		return stored.keyID, nil
	}
	if err != nil {
		return "", err
	}
	current, err := c.currentKey(ctx, stored.manifest.Key, metadata.RawRequest)
	if err != nil {
		return "", err
	}
	return KeyID(current)
}

func (c *Cache) planCollectionLocked(view retentionView, superseded map[string]struct{}, now time.Time) eviction {
	planned := eviction{}
	templates, err := c.validTemplatesLocked(&planned)
	if err != nil {
		planned.fail(err)
		return planned
	}
	present := make(map[string]struct{}, len(templates))
	kept := make([]storedTemplate, 0, len(templates))
	for _, candidate := range templates {
		present[candidate.keyID] = struct{}{}
		reason, collectible := c.collectionReason(candidate, view, superseded, now)
		if collectible && c.evictLocked(&planned, candidate, reason) {
			continue
		}
		kept = append(kept, candidate)
	}
	for keyID := range view.released {
		if _, found := present[keyID]; !found {
			planned.settled = append(planned.settled, keyID)
		}
	}
	if err := c.planOrphanSeedsLocked(&planned, kept); err != nil {
		planned.fail(err)
		return planned
	}
	c.planOverLimitLocked(&planned, kept, view, now)
	return planned
}

func (c *Cache) collectionReason(
	candidate storedTemplate,
	view retentionView,
	superseded map[string]struct{},
	now time.Time,
) (string, bool) {
	if _, found := superseded[candidate.keyID]; found {
		return reasonSuperseded, true
	}
	if view.releases(candidate.keyID) {
		return reasonReleased, true
	}
	if view.synced && !view.retains(candidate.keyID) && now.Sub(candidate.manifest.lastUsed()) > c.maxUnusedAge {
		return reasonExpired, true
	}
	return "", false
}

func (c *Cache) validTemplatesLocked(planned *eviction) ([]storedTemplate, error) {
	stored, unreadable, err := c.listStoredLocked()
	if err != nil {
		return nil, err
	}
	for _, keyID := range unreadable {
		c.discardLocked(planned, keyID, reasonUnreadable)
	}
	templates := make([]storedTemplate, 0, len(stored))
	for _, candidate := range stored {
		refreshed, err := c.refreshStoredLocked(candidate.keyID, candidate.manifest, candidate.manifest.Key)
		if err != nil {
			c.discardLocked(planned, candidate.keyID, reasonInvalid)
			continue
		}
		templates = append(templates, storedTemplate{keyID: candidate.keyID, manifest: refreshed})
	}
	return templates, nil
}

func (c *Cache) discardLocked(planned *eviction, keyID, reason string) {
	if err := os.RemoveAll(c.paths.SystemTemplate(keyID)); err != nil {
		planned.fail(fmt.Errorf("remove %s runtime template %s: %w", reason, keyID, err))
		return
	}
	c.logger.Info("collected runtime template", "template_key", keyID, "reason", reason)
	planned.settled = append(planned.settled, keyID)
}

func (c *Cache) planOrphanSeedsLocked(planned *eviction, templates []storedTemplate) error {
	instances, err := instancestore.ListRecords(c.paths)
	if err != nil {
		return fmt.Errorf("inspect runtime template dependencies: %w", err)
	}
	referenced := make(map[string]struct{}, len(templates))
	for _, stored := range templates {
		referenced[stored.manifest.SeedID] = struct{}{}
	}
	for _, instance := range instances {
		if !instance.TemplateSeed {
			continue
		}
		_, building := c.building[instance.ID]
		_, reclaiming := c.reclaiming[instance.ID]
		_, isReferenced := referenced[instance.ID]
		if building || reclaiming || isReferenced {
			continue
		}
		c.logger.Info("collected runtime template seed without a manifest", "seed_id", instance.ID, "state", instance.State)
		c.reclaiming[instance.ID] = struct{}{}
		planned.seeds = append(planned.seeds, instance.ID)
	}
	return nil
}

func (c *Cache) planOverLimitLocked(planned *eviction, templates []storedTemplate, view retentionView, now time.Time) {
	totalBytes := int64(0)
	usage := make(map[string]templateDiskUsage, len(templates))
	for _, stored := range templates {
		usage[stored.keyID] = c.diskUsage(stored.manifest)
		totalBytes += usage[stored.keyID].total()
	}
	excessEntries := max(0, len(templates)-c.cacheEntries)
	if excessEntries == 0 && totalBytes <= c.cacheBytes {
		return
	}
	c.sortCollectionOrder(templates, view, now)
	for _, candidate := range templates {
		if excessEntries == 0 && totalBytes <= c.cacheBytes {
			break
		}
		if view.retains(candidate.keyID) {
			continue
		}
		freedBytes := c.reclaimableBytes(candidate.manifest, usage[candidate.keyID])
		if !c.evictLocked(planned, candidate, reasonOverLimit) {
			continue
		}
		excessEntries = max(0, excessEntries-1)
		totalBytes -= freedBytes
	}
	if excessEntries > 0 {
		planned.fail(fmt.Errorf("runtime template cache remains %d entries over its limit", excessEntries))
	}
	if totalBytes > c.cacheBytes {
		planned.fail(fmt.Errorf("runtime template cache remains %d bytes over its limit", totalBytes-c.cacheBytes))
	}
}

func (c *Cache) evictLocked(planned *eviction, candidate storedTemplate, reason string) bool {
	seedID := candidate.manifest.SeedID
	if _, building := c.building[seedID]; building {
		return false
	}
	if err := os.RemoveAll(c.paths.SystemTemplate(candidate.keyID)); err != nil {
		planned.fail(fmt.Errorf("remove runtime template manifest %s: %w", candidate.keyID, err))
		return false
	}
	c.logger.Info(
		"collected runtime template",
		"template_key", candidate.keyID,
		"reason", reason,
		"last_used", candidate.manifest.lastUsed(),
	)
	c.reclaiming[seedID] = struct{}{}
	planned.seeds = append(planned.seeds, seedID)
	planned.settled = append(planned.settled, candidate.keyID)
	return true
}

func (c *Cache) reclaim(ctx context.Context, seedIDs []string) error {
	var reclaimErrors []error
	for _, seedID := range seedIDs {
		if err := c.instances.Destroy(ctx, seedID); err != nil {
			reclaimErrors = append(reclaimErrors, fmt.Errorf("destroy runtime template seed %s: %w", seedID, err))
		}
		c.mu.Lock()
		delete(c.reclaiming, seedID)
		c.mu.Unlock()
	}
	return errors.Join(reclaimErrors...)
}

func (c *Cache) sortCollectionOrder(templates []storedTemplate, view retentionView, now time.Time) {
	sort.SliceStable(templates, func(left, right int) bool {
		leftRetained, rightRetained := view.retains(templates[left].keyID), view.retains(templates[right].keyID)
		if leftRetained != rightRetained {
			return rightRetained
		}
		leftResident, rightResident := c.resident(templates[left], now), c.resident(templates[right], now)
		if leftResident != rightResident {
			return rightResident
		}
		return templates[left].manifest.lastUsed().Before(templates[right].manifest.lastUsed())
	})
}

func (c *Cache) resident(stored storedTemplate, now time.Time) bool {
	return now.Sub(stored.manifest.CreatedAt) < c.touchInterval()
}

func (c *Cache) remove(ctx context.Context, keyID string) error {
	if keyID == "" || filepath.Base(keyID) != keyID {
		return fmt.Errorf("runtime template key %q is invalid", keyID)
	}
	seedID, removed, err := c.removeManifest(keyID)
	if err != nil || !removed {
		return err
	}
	return c.reclaim(ctx, []string{seedID})
}

func (c *Cache) removeManifest(keyID string) (string, bool, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.queue, keyID)
	stored, err := c.loadManifest(keyID)
	if errors.Is(err, os.ErrNotExist) {
		return "", false, nil
	}
	if err != nil {
		return "", false, fmt.Errorf("load runtime template %s: %w", keyID, err)
	}
	if _, building := c.building[stored.SeedID]; building {
		return "", false, fmt.Errorf("remove runtime template %s: %w", keyID, errInUse)
	}
	if err := os.RemoveAll(c.paths.SystemTemplate(keyID)); err != nil {
		return "", false, fmt.Errorf("remove runtime template %s: %w", keyID, err)
	}
	c.reclaiming[stored.SeedID] = struct{}{}
	return stored.SeedID, true, nil
}

func (c *Cache) SuperviseCollection(ctx context.Context) {
	interval := time.NewTicker(c.collectionInterval())
	defer interval.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-interval.C:
		case <-c.collections:
		}
		if err := c.Collect(ctx); err != nil && ctx.Err() == nil {
			c.logger.WarnContext(ctx, "could not fully collect runtime templates", "error", err)
		}
		if err := c.images.ReleaseOrphans(ctx); err != nil && ctx.Err() == nil {
			c.logger.WarnContext(ctx, "could not release orphaned images", "error", err)
		}
		c.admission.RequestSample()
	}
}

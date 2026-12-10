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
	"maps"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"golang.org/x/sync/singleflight"
)

type queuedSeed struct {
	key      Key
	request  microvm.CreateRequest
	reason   string
	demanded bool
	queuedAt time.Time
}

type seedCandidate struct {
	keyID    string
	request  microvm.CreateRequest
	demanded bool
}

func (c *Cache) PreparedSeed(ctx context.Context, keyID string, key Key) (string, error) {
	c.mu.Lock()
	reused := c.reuseLocked(ctx, keyID, key)
	c.mu.Unlock()
	if reused {
		return seedIDFor(keyID), nil
	}
	return "", ErrNotPrepared
}

func (c *Cache) storedSeed(ctx context.Context, keyID string, key Key) (string, error) {
	c.mu.Lock()
	prepared := c.preparedLocked(ctx, keyID, key)
	c.mu.Unlock()
	if prepared {
		return seedIDFor(keyID), nil
	}
	return "", ErrNotPrepared
}

func (c *Cache) prepareDemanded(ctx context.Context, keyID string, key Key, request microvm.CreateRequest) {
	c.mu.Lock()
	defer c.mu.Unlock()
	_, queued := c.queue[keyID]
	if !queued && !c.repeatedMissLocked(keyID, time.Now()) {
		return
	}
	c.prepareLocked(ctx, keyID, queuedSeed{key: key, request: request, demanded: true})
}

func (c *Cache) repeatedMissLocked(keyID string, now time.Time) bool {
	window := c.touchInterval()
	maps.DeleteFunc(c.misses, func(_ string, missedAt time.Time) bool { return now.Sub(missedAt) >= window })
	if _, missed := c.misses[keyID]; missed {
		delete(c.misses, keyID)
		return true
	}
	c.misses[keyID] = now
	return false
}

func (c *Cache) prepare(ctx context.Context, keyID string, seed queuedSeed) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.prepareLocked(ctx, keyID, seed)
}

func (c *Cache) prepareLocked(ctx context.Context, keyID string, seed queuedSeed) {
	if c.preparedLocked(ctx, keyID, seed.key) {
		return
	}
	seed.queuedAt = time.Now()
	if queued, found := c.queue[keyID]; found {
		seed.reason = queued.reason
		seed.demanded = seed.demanded || queued.demanded
	}
	c.enqueueLocked(ctx, keyID, seed)
}

func (c *Cache) buildQueued(ctx context.Context) {
	for ctx.Err() == nil {
		keyID, seed, found := c.nextReady(ctx)
		if !found {
			return
		}
		if result := <-c.build(ctx, keyID, seed); errors.Is(result.Err, errDeferred) {
			return
		}
	}
}

func (c *Cache) nextReady(ctx context.Context) (string, queuedSeed, bool) {
	for _, candidate := range c.queuedCandidates() {
		if err := c.seedReady(ctx, candidate); err != nil {
			c.deferQueued(ctx, candidate.keyID, err)
			continue
		}
		if seed, claimed := c.claimQueued(candidate.keyID); claimed {
			return candidate.keyID, seed, true
		}
	}
	return "", queuedSeed{}, false
}

func (c *Cache) queuedCandidates() []seedCandidate {
	c.mu.Lock()
	defer c.mu.Unlock()
	now := time.Now()
	maps.DeleteFunc(c.queue, func(_ string, seed queuedSeed) bool { return now.Sub(seed.queuedAt) > c.maxUnusedAge })
	candidates := make([]seedCandidate, 0, len(c.queue))
	for keyID, seed := range c.queue {
		candidates = append(candidates, seedCandidate{keyID: keyID, request: seed.request, demanded: seed.demanded})
	}
	slices.SortFunc(candidates, func(left, right seedCandidate) int {
		if left.demanded != right.demanded {
			if left.demanded {
				return -1
			}
			return 1
		}
		return strings.Compare(left.keyID, right.keyID)
	})
	return candidates
}

func (c *Cache) deferQueued(ctx context.Context, keyID string, cause error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if seed, queued := c.queue[keyID]; queued {
		c.deferLocked(ctx, keyID, seed, cause)
	}
}

func (c *Cache) claimQueued(keyID string) (queuedSeed, bool) {
	c.mu.Lock()
	defer c.mu.Unlock()
	seed, queued := c.queue[keyID]
	if queued {
		delete(c.queue, keyID)
	}
	return seed, queued
}

func (c *Cache) enqueueLocked(ctx context.Context, keyID string, seed queuedSeed) {
	if _, queued := c.queue[keyID]; !queued {
		c.logger.DebugContext(ctx, "runtime template seed queued", "template_key", keyID)
	}
	c.queue[keyID] = seed
	select {
	case c.queued <- struct{}{}:
	default:
	}
}

func (c *Cache) deferLocked(ctx context.Context, keyID string, seed queuedSeed, cause error) {
	if seed.reason != cause.Error() {
		c.logger.DebugContext(ctx, "runtime template seed deferred", "template_key", keyID, "reason", cause)
	}
	seed.reason = cause.Error()
	c.queue[keyID] = seed
}

func (c *Cache) build(ctx context.Context, keyID string, seed queuedSeed) <-chan singleflight.Result {
	return c.builds.DoChan(keyID, func() (any, error) {
		buildContext, cancel := context.WithTimeout(ctx, buildTimeout)
		defer cancel()
		seedID, err := c.seedOnce(buildContext, keyID, seed.key, seed.request)
		c.recordOutcome(buildContext, keyID, seed, err)
		return seedID, err
	})
}

func (c *Cache) recordOutcome(ctx context.Context, keyID string, seed queuedSeed, err error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if !errors.Is(err, errDeferred) {
		delete(c.queue, keyID)
		if err != nil {
			c.logger.WarnContext(ctx, "could not prepare runtime template", "template_key", keyID, "error", err)
		}
		return
	}
	c.deferLocked(ctx, keyID, seed, err)
	c.enqueueLocked(ctx, keyID, c.queue[keyID])
}

func (c *Cache) seedOnce(ctx context.Context, keyID string, key Key, request microvm.CreateRequest) (string, error) {
	seedID := seedIDFor(keyID)
	if request.ID != seedID {
		return "", fmt.Errorf("template seed request %s does not match seed identity %s", request.ID, seedID)
	}
	reused, err := c.reuseOrReserve(ctx, keyID, key)
	if err != nil || reused {
		return seedID, err
	}
	defer c.release(seedID)
	startedAt := time.Now()
	select {
	case c.buildSlots <- struct{}{}:
		defer func() { <-c.buildSlots }()
	case <-ctx.Done():
		return "", fmt.Errorf("wait for runtime template build slot: %w", ctx.Err())
	}
	if err := c.clearStaleSeed(ctx, seedID); err != nil {
		return "", err
	}
	if err := c.buildSeed(ctx, request); err != nil {
		return "", err
	}
	if err := c.recordSeed(ctx, keyID, key, seedID); err != nil {
		return "", err
	}
	c.logger.InfoContext(ctx, "runtime template prepared", "template_key", keyID, "build_ms", time.Since(startedAt).Milliseconds())
	return seedID, nil
}

func (c *Cache) recordSeed(ctx context.Context, keyID string, key Key, seedID string) (returnErr error) {
	recorded := false
	defer func() {
		if recorded {
			return
		}
		if err := c.destroySeed(context.WithoutCancel(ctx), seedID); err != nil {
			returnErr = errors.Join(returnErr, fmt.Errorf("discard unrecorded template seed: %w", err))
		}
	}()
	built, err := c.captureSeed(seedID)
	if err != nil {
		return fmt.Errorf("record runtime template artifacts: %w", err)
	}
	now := time.Now().UTC()
	stored := manifest{
		Key:        key,
		SeedID:     seedID,
		Artifacts:  built,
		CreatedAt:  now,
		LastUsedAt: now,
	}
	if err := c.validateSeed(stored, key, verifyArtifactIdentity); err != nil {
		c.Invalidate(keyID)
		return fmt.Errorf("validate completed runtime template: %w", err)
	}
	if err := c.record(keyID, stored); err != nil {
		return err
	}
	recorded = true
	c.requestCollection()
	return nil
}

func (c *Cache) reuseOrReserve(ctx context.Context, keyID string, key Key) (bool, error) {
	seedID := seedIDFor(keyID)
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.reuseLocked(ctx, keyID, key) {
		return true, nil
	}
	if _, reclaiming := c.reclaiming[seedID]; reclaiming {
		return false, errReclaiming
	}
	c.building[seedID] = struct{}{}
	return false, nil
}

func (c *Cache) reuseLocked(ctx context.Context, keyID string, key Key) bool {
	stored, prepared := c.storedLocked(ctx, keyID, key)
	if prepared {
		c.touchLocked(ctx, keyID, stored)
	}
	return prepared
}

func (c *Cache) preparedLocked(ctx context.Context, keyID string, key Key) bool {
	_, prepared := c.storedLocked(ctx, keyID, key)
	return prepared
}

func (c *Cache) storedLocked(ctx context.Context, keyID string, key Key) (manifest, bool) {
	stored, err := c.loadManifest(keyID)
	switch {
	case err == nil:
		if refreshed, refreshErr := c.refreshStoredLocked(keyID, stored, key); refreshErr == nil {
			return refreshed, true
		}
		c.invalidateLocked(keyID)
	case !errors.Is(err, os.ErrNotExist):
		c.logger.WarnContext(ctx, "discarding unreadable runtime template manifest", "template_key", keyID, "error", err)
		c.invalidateLocked(keyID)
	}
	return manifest{}, false
}

func (c *Cache) touchLocked(ctx context.Context, keyID string, stored manifest) {
	now := time.Now().UTC()
	if !stored.LastUsedAt.IsZero() && now.Sub(stored.LastUsedAt) < c.touchInterval() {
		return
	}
	stored.LastUsedAt = now
	if err := c.writeManifest(keyID, stored); err != nil {
		c.logger.WarnContext(ctx, "could not update runtime template usage", "template_key", keyID, "error", err)
	}
}

func (c *Cache) touchInterval() time.Duration {
	return min(usageTouchInterval, c.maxUnusedAge/touchesPerUnusedAge)
}

func (c *Cache) release(seedID string) {
	c.mu.Lock()
	delete(c.building, seedID)
	c.mu.Unlock()
}

func (c *Cache) record(keyID string, stored manifest) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.writeManifest(keyID, stored)
}

func (c *Cache) clearStaleSeed(ctx context.Context, seedID string) error {
	existing, err := instancestore.Read(c.paths, seedID)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("inspect template seed: %w", err)
	}
	if !existing.TemplateSeed {
		return fmt.Errorf("template seed identifier collides with runtime %s", seedID)
	}
	if err := c.destroySeed(ctx, seedID); err != nil {
		return fmt.Errorf("remove incompatible template seed: %w", err)
	}
	return nil
}

func (c *Cache) captureSeed(seedID string) (artifacts, error) {
	if err := c.shareSnapshot(seedID); err != nil {
		return artifacts{}, err
	}
	return c.captureArtifacts(seedID)
}

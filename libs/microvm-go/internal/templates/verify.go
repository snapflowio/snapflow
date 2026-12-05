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
	"sort"
)

func (c *Cache) PreparedKeys(ctx context.Context) ([]string, error) {
	if !c.cloneable() {
		return []string{}, nil
	}
	keys, invalid, err := c.listPrepared(ctx)
	if err != nil {
		return nil, err
	}
	for _, keyID := range invalid {
		if removeErr := c.remove(ctx, keyID); removeErr != nil {
			c.logger.WarnContext(ctx, "could not discard invalid runtime template", "template_key", keyID, "error", removeErr)
		}
	}
	return keys, nil
}

func (c *Cache) listPrepared(ctx context.Context) ([]string, []string, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	entries, err := os.ReadDir(c.paths.SystemTemplatesDir())
	if errors.Is(err, os.ErrNotExist) {
		return []string{}, []string{}, nil
	}
	if err != nil {
		return nil, nil, fmt.Errorf("list prepared runtime templates: %w", err)
	}
	keys := make([]string, 0, len(entries))
	var invalid []string
	for _, entry := range entries {
		if err := ctx.Err(); err != nil {
			return nil, nil, err
		}
		if !entry.IsDir() {
			continue
		}
		if err := c.validatePrepared(entry.Name()); err != nil {
			c.logger.WarnContext(ctx, "discarding invalid runtime template", "template_key", entry.Name(), "error", err)
			invalid = append(invalid, entry.Name())
			continue
		}
		keys = append(keys, entry.Name())
	}
	sort.Strings(keys)
	return keys, invalid, nil
}

func (c *Cache) validatePrepared(directory string) error {
	stored, err := c.loadManifest(directory)
	if err != nil {
		return fmt.Errorf("load prepared runtime template: %w", err)
	}
	keyID, err := KeyID(stored.Key)
	if err != nil {
		return fmt.Errorf("identify prepared runtime template: %w", err)
	}
	if keyID != directory {
		return fmt.Errorf("prepared runtime template directory does not match manifest key %s", keyID)
	}
	return c.validateSeed(stored, stored.Key, verifyArtifactIdentity)
}

func (c *Cache) VerifyStored(ctx context.Context) {
	keys, err := c.keysByRecentUse()
	if err != nil {
		c.logger.WarnContext(ctx, "could not list runtime templates for content verification", "error", err)
		return
	}
	for _, keyID := range keys {
		if ctx.Err() != nil {
			return
		}
		verifyErr := c.verifyStored(keyID)
		if verifyErr == nil || errors.Is(verifyErr, os.ErrNotExist) {
			continue
		}
		c.logger.WarnContext(ctx, "removing runtime template that failed content verification", "template_key", keyID, "error", verifyErr)
		if removeErr := c.remove(ctx, keyID); removeErr != nil {
			c.logger.WarnContext(ctx, "could not remove unverified runtime template", "template_key", keyID, "error", removeErr)
		}
	}
}

func (c *Cache) verifyStored(keyID string) error {
	stored, err := c.storedManifest(keyID)
	if err != nil {
		return err
	}
	return c.validateSeed(stored, stored.Key, verifyArtifactContent)
}

func (c *Cache) storedManifest(keyID string) (manifest, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.loadManifest(keyID)
}

func (c *Cache) keysByRecentUse() ([]string, error) {
	c.mu.RLock()
	defer c.mu.RUnlock()
	templates, _, err := c.listStoredLocked()
	if err != nil {
		return nil, err
	}
	sort.Slice(templates, func(left, right int) bool {
		return templates[left].manifest.lastUsed().After(templates[right].manifest.lastUsed())
	})
	keys := make([]string, len(templates))
	for index, stored := range templates {
		keys[index] = stored.keyID
	}
	return keys, nil
}

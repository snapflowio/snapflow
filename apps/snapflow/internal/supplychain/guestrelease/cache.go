// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package guestrelease

import (
	"context"
	"log/slog"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

const (
	cacheDirectoryMode    = 0o700
	cacheFileMode         = 0o600
	maximumCacheFileBytes = 64 << 10
	cacheFileSuffix       = ".json"
	cacheNameSeparator    = "-"
	platformSeparator     = "/"
)

type cacheEntry struct {
	path     string
	digest   string
	platform string
}

func (resolver Resolver) cacheEntry(releaseDigest string, controlProtocol int) cacheEntry {
	name := strings.Join([]string{
		digest.Digest(releaseDigest).Encoded(),
		strings.ReplaceAll(resolver.Platform, platformSeparator, cacheNameSeparator),
		strconv.Itoa(controlProtocol),
	}, cacheNameSeparator)
	return cacheEntry{
		path: filepath.Join(resolver.CacheDirectory, name+cacheFileSuffix), digest: releaseDigest, platform: resolver.Platform,
	}
}

func (entry cacheEntry) read(ctx context.Context) *Release {
	var stored releaseConfig
	found, err := state.ReadJSONFile(entry.path, maximumCacheFileBytes, &stored)
	if !found && err == nil {
		return nil
	}
	var resolved *Release
	if err == nil {
		resolved, err = newRelease(stored)
	}
	if err != nil || resolved.Digest != entry.digest || resolved.Platform != entry.platform {
		slog.WarnContext(ctx, "Ignoring an unusable cached guest release", "path", entry.path, "error", err)
		return nil
	}
	return resolved
}

func (entry cacheEntry) write(ctx context.Context, resolved releaseConfig) {
	if err := state.WriteJSONFile(entry.path, resolved, cacheDirectoryMode, cacheFileMode); err != nil {
		slog.WarnContext(ctx, "Could not cache the guest release; the next start reads it from the registry again", "path", entry.path, "error", err)
	}
}

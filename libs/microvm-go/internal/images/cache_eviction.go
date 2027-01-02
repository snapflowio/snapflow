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

package images

import (
	"cmp"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"sync"
	"time"

	"github.com/opencontainers/go-digest"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/fs/diskusage"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

const (
	evictionLeastRecentlyUsed = "least_recently_used"
	evictionUnreachable       = "unreachable_layout"
)

type CacheIndex struct {
	mu    sync.Mutex
	store *Store
}

func (c *CacheIndex) attach(store *Store) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.store = store
}

func (c *CacheIndex) EvictableFiles() ([]string, error) {
	c.mu.Lock()
	store := c.store
	c.mu.Unlock()
	if store == nil {
		return nil, nil
	}
	return store.EvictableFiles()
}

type cacheWants struct {
	mu       sync.Mutex
	declared bool
	names    map[string]bool
	lastUsed map[string]time.Time
}

type cacheEntry struct {
	repositoryDir string
	digestHex     string
	dir           string
	files         []string
	lastUsed      time.Time
}

func (s *Store) SetWanted(names []string) {
	s.wants.mu.Lock()
	defer s.wants.mu.Unlock()
	s.wants.declared = true
	s.wants.names = make(map[string]bool, len(names))
	for _, name := range names {
		s.wants.names[name] = true
	}
}

func (s *Store) WantsDeclared() bool {
	s.wants.mu.Lock()
	defer s.wants.mu.Unlock()
	return s.wants.declared
}

func (s *Store) Keep(name string) {
	s.wants.mu.Lock()
	defer s.wants.mu.Unlock()
	if s.wants.names == nil {
		s.wants.names = make(map[string]bool)
	}
	s.wants.names[name] = true
}

func (s *Store) EvictableFiles() ([]string, error) {
	entries, err := s.evictableEntries()
	if err != nil {
		return nil, err
	}
	var files []string
	for _, entry := range entries {
		files = append(files, entry.files...)
	}
	slices.Sort(files)
	return slices.Compact(files), nil
}

func (s *Store) EvictLeastRecentlyUsed(ctx context.Context, usedBefore time.Time) (diskusage.Reclaimed, bool, error) {
	entries, err := s.evictableEntries()
	if err != nil {
		return diskusage.Reclaimed{}, false, err
	}
	for _, entry := range entries {
		if !usedBefore.IsZero() && !entry.lastUsed.Before(usedBefore) {
			continue
		}
		reclaimed, evicted, err := s.evict(ctx, entry, evictionLeastRecentlyUsed)
		if err != nil || evicted {
			return reclaimed, evicted, err
		}
	}
	return diskusage.Reclaimed{}, false, nil
}

func (s *Store) evict(ctx context.Context, entry cacheEntry, reason string) (diskusage.Reclaimed, bool, error) {
	s.releases.Lock()
	defer s.releases.Unlock()
	if err := ctx.Err(); err != nil {
		return diskusage.Reclaimed{}, false, err
	}
	kept, err := s.keptDirs()
	if err != nil {
		return diskusage.Reclaimed{}, false, err
	}
	protected, err := s.protected.ProtectedImageDirs()
	if err != nil {
		return diskusage.Reclaimed{}, false, fmt.Errorf("find images held by runtimes: %w", err)
	}
	if kept[entry.dir] || protected[entry.dir] || s.isPreparing(entry.digestHex) {
		return diskusage.Reclaimed{}, false, nil
	}
	reclaimed := diskusage.Reclaimed{
		Kind:  diskusage.ReclaimedImage,
		Item:  s.cachedImageName(entry),
		Bytes: diskusage.FilesAllocatedBytes(entry.files),
	}
	if err := unlinkDigest(entry.repositoryDir, entry.digestHex); err != nil {
		return diskusage.Reclaimed{}, false, err
	}
	if err := os.RemoveAll(entry.dir); err != nil {
		return diskusage.Reclaimed{}, false, fmt.Errorf("remove cached image %s: %w", entry.dir, err)
	}
	held, err := s.digestHeld(entry.digestHex)
	if err != nil {
		return reclaimed, true, err
	}
	if !held {
		if err := s.layout.Remove(entry.digestHex); err != nil {
			return reclaimed, true, fmt.Errorf("remove cached layers of image %s: %w", entry.dir, err)
		}
	}
	if err := removeIfEmpty(entry.repositoryDir); err != nil {
		return reclaimed, true, err
	}
	s.logger.InfoContext(ctx, "removed a cached image",
		"image", reclaimed.Item, "bytes", reclaimed.Bytes, "reason", reason, "last_used", entry.lastUsed)
	return reclaimed, true, nil
}

func (s *Store) cachedImageName(entry cacheEntry) string {
	repository, err := filepath.Rel(s.paths.ImagesDir(), entry.repositoryDir)
	if err != nil {
		return entry.dir
	}
	return datadir.ImageRepositoryFromDir(repository) + imageref.DigestSeparator + digest.NewDigestFromEncoded(digest.SHA256, entry.digestHex).String()
}

func unlinkDigest(repositoryDir, digestHexValue string) error {
	links, err := os.ReadDir(repositoryDir)
	if err != nil {
		return fmt.Errorf("read image repository %s: %w", repositoryDir, err)
	}
	for _, link := range links {
		if link.Type()&os.ModeSymlink == 0 {
			continue
		}
		path := filepath.Join(repositoryDir, link.Name())
		target, err := os.Readlink(path)
		if err != nil {
			return fmt.Errorf("read image reference link %s: %w", path, err)
		}
		if target != digestHexValue {
			continue
		}
		if err := fileio.Remove(path, "image reference link "+path); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) evictableEntries() ([]cacheEntry, error) {
	s.wants.mu.Lock()
	declared := s.wants.declared
	s.wants.mu.Unlock()
	if !declared {
		return nil, nil
	}
	kept, err := s.keptDirs()
	if err != nil {
		return nil, err
	}
	protected, err := s.protected.ProtectedImageDirs()
	if err != nil {
		return nil, fmt.Errorf("find images held by runtimes: %w", err)
	}
	dirs, err := s.cachedDigestDirs()
	if err != nil {
		return nil, err
	}
	entries, keptTags := s.classify(dirs, func(entry cacheEntry) bool {
		return kept[entry.dir] || protected[entry.dir] || s.isPreparing(entry.digestHex) || s.pinnedDir(entry.dir)
	})
	if err := s.attachLayers(entries, keptTags); err != nil {
		return nil, err
	}
	slices.SortFunc(entries, func(left, right cacheEntry) int {
		return cmp.Or(left.lastUsed.Compare(right.lastUsed), cmp.Compare(left.dir, right.dir))
	})
	return entries, nil
}

func (s *Store) classify(dirs []cacheEntry, needed func(cacheEntry) bool) ([]cacheEntry, map[string]bool) {
	s.wants.mu.Lock()
	defer s.wants.mu.Unlock()
	if s.wants.lastUsed == nil {
		s.wants.lastUsed = make(map[string]time.Time)
	}
	now := time.Now()
	keptTags := make(map[string]bool)
	present := make(map[string]bool, len(dirs))
	var entries []cacheEntry
	for _, entry := range dirs {
		present[entry.dir] = true
		if needed(entry) {
			s.wants.lastUsed[entry.dir] = now
			keptTags[entry.digestHex] = true
			continue
		}
		entry.lastUsed = s.wants.lastUsed[entry.dir]
		if entry.lastUsed.IsZero() {
			entry.lastUsed = modifiedAt(filepath.Join(entry.dir, imageMetadataFile))
		}
		entries = append(entries, entry)
	}
	for dir := range s.wants.lastUsed {
		if !present[dir] {
			delete(s.wants.lastUsed, dir)
		}
	}
	return entries, keptTags
}

func (s *Store) attachLayers(entries []cacheEntry, keptTags map[string]bool) error {
	blobs, err := s.layout.BlobsByTag()
	if err != nil {
		return err
	}
	keptBlobs := make(map[string]bool)
	for tag := range keptTags {
		for _, blob := range blobs[tag] {
			keptBlobs[blob] = true
		}
	}
	for index := range entries {
		for _, blob := range blobs[entries[index].digestHex] {
			if !keptBlobs[blob] {
				entries[index].files = append(entries[index].files, blob)
			}
		}
	}
	return nil
}

func modifiedAt(path string) time.Time {
	info, err := os.Stat(path)
	if err != nil {
		return time.Time{}
	}
	return info.ModTime()
}

func (s *Store) keptDirs() (map[string]bool, error) {
	s.wants.mu.Lock()
	names := make([]string, 0, len(s.wants.names))
	for name := range s.wants.names {
		names = append(names, name)
	}
	s.wants.mu.Unlock()
	kept := make(map[string]bool, len(names)+len(s.bundles))
	for _, name := range names {
		record, err := s.ReadReference(name)
		switch {
		case err == nil:
			kept[s.paths.ImageDigestDir(record.Repository, record.DigestHex())] = true
		case errors.Is(err, os.ErrNotExist), errors.Is(err, errCorruptMetadata), errors.Is(err, imageref.ErrInvalidReference):
		default:
			return nil, fmt.Errorf("resolve wanted image %s: %w", name, err)
		}
	}
	for _, bundle := range s.bundles {
		reference, err := imageref.ParseReference(bundle.Image)
		if err != nil {
			return nil, fmt.Errorf("parse platform bundle %s: %w", bundle.Name, err)
		}
		if reference.IsDigest() {
			kept[s.paths.ImageDigestDir(reference.Repository(), reference.DigestHex())] = true
		}
	}
	return kept, nil
}

func (s *Store) pinnedDir(dir string) bool {
	data, err := os.ReadFile(filepath.Join(dir, imageMetadataFile))
	if err != nil {
		return false
	}
	var record Record
	return json.Unmarshal(data, &record) == nil && s.isPinned(record.Reference, record)
}

func (s *Store) cachedDigestDirs() ([]cacheEntry, error) {
	root := s.paths.ImagesDir()
	var entries []cacheEntry
	err := filepath.WalkDir(root, func(path string, entry os.DirEntry, walkErr error) error {
		if walkErr != nil {
			return walkErr
		}
		if !entry.IsDir() || !imageref.DigestDirectoryPattern.MatchString(entry.Name()) {
			return nil
		}
		files := []string{filepath.Join(path, datadir.ImageDiskName)}
		entries = append(entries, cacheEntry{
			repositoryDir: filepath.Dir(path), digestHex: entry.Name(), dir: path, files: files,
		})
		return filepath.SkipDir
	})
	if errors.Is(err, os.ErrNotExist) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("list cached images: %w", err)
	}
	return entries, nil
}

func (s *Store) RemoveUnreachable(ctx context.Context) ([]diskusage.Reclaimed, error) {
	dirs, err := s.cachedDigestDirs()
	if err != nil {
		return nil, err
	}
	var removed []diskusage.Reclaimed
	for _, entry := range dirs {
		if s.reachable(entry) {
			continue
		}
		reclaimed, evicted, err := s.evict(ctx, entry, evictionUnreachable)
		if err != nil {
			return removed, err
		}
		if evicted {
			removed = append(removed, reclaimed)
		}
	}
	if len(removed) == 0 {
		return nil, nil
	}
	s.releases.Lock()
	defer s.releases.Unlock()
	return removed, s.removeEmptyRepositories()
}

func (s *Store) reachable(entry cacheEntry) bool {
	repository, err := filepath.Rel(s.paths.ImagesDir(), entry.repositoryDir)
	if err != nil {
		return false
	}
	return s.paths.ImageRepositoryDir(datadir.ImageRepositoryFromDir(repository)) == entry.repositoryDir
}

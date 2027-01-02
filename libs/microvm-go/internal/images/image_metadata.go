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
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"time"

	v1 "github.com/google/go-containerregistry/pkg/v1"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

const imageMetadataFile = "metadata.json"

func (s *Store) Write(record Record) error {
	if record.Repository == "" || record.Digest == "" {
		return errors.New("image record repository and digest are required")
	}
	record.UpdatedAt = time.Now().UTC()
	if record.CreatedAt.IsZero() {
		record.CreatedAt = record.UpdatedAt
	}
	data, err := json.MarshalIndent(record, "", "  ")
	if err != nil {
		return fmt.Errorf("encode image metadata: %w", err)
	}
	target := s.paths.ImageMetadata(record.Repository, digestHex(record.Digest))
	if err := fileio.WriteAtomic(target, data, fileio.PrivateFile); err != nil {
		return fmt.Errorf("install image metadata: %w", err)
	}
	if err := fileio.SyncPaths(target); err != nil {
		return fmt.Errorf("commit image metadata: %w", err)
	}
	return nil
}

func (s *Store) Read(repository, digest string) (Record, error) {
	data, err := os.ReadFile(s.paths.ImageMetadata(repository, digestHex(digest)))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Record{}, os.ErrNotExist
		}
		return Record{}, fmt.Errorf("read image metadata: %w", err)
	}
	var record Record
	if err := json.Unmarshal(data, &record); err != nil {
		return Record{}, fmt.Errorf("%w: decode image metadata: %w", errCorruptMetadata, err)
	}
	return record, nil
}

func (s *Store) ReadReference(imageRef string) (Record, error) {
	ref, err := imageref.ParseReference(imageRef)
	if err != nil {
		return Record{}, err
	}
	if ref.IsDigest() {
		record, err := s.Read(ref.Repository(), ref.Digest())
		if !errors.Is(err, os.ErrNotExist) {
			return record, err
		}
		return s.readLinked(ref.Repository(), s.paths.ImageDigestAliasLink(ref.Repository(), ref.DigestHex()))
	}
	if ref.Tag() == "" {
		return Record{}, os.ErrNotExist
	}
	return s.readLinked(ref.Repository(), s.paths.ImageTagLink(ref.Repository(), ref.Tag()))
}

func (s *Store) readLinked(repository, link string) (Record, error) {
	digestHexValue, err := os.Readlink(link)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return Record{}, os.ErrNotExist
		}
		return Record{}, fmt.Errorf("read image reference link: %w", err)
	}
	return s.Read(repository, digestHexValue)
}

func (s *Store) loadImage(imageRef string) (Record, v1.Image, error) {
	record, err := s.ReadReference(imageRef)
	if err != nil {
		return Record{}, nil, err
	}
	image, err := s.layout.Image(record.DigestHex())
	if err != nil {
		return Record{}, nil, err
	}
	return record, image, nil
}

func (s *Store) Count() (int, error) {
	count := 0
	err := filepath.WalkDir(s.paths.ImagesDir(), func(path string, entry os.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() || entry.Name() != imageMetadataFile {
			return nil
		}
		count++
		return nil
	})
	if errors.Is(err, os.ErrNotExist) {
		return 0, nil
	}
	return count, err
}

func (s *Store) ReadyDigests() ([]string, error) {
	if _, err := os.Stat(s.paths.ImagesDir()); errors.Is(err, os.ErrNotExist) {
		return []string{}, nil
	} else if err != nil {
		return nil, fmt.Errorf("inspect prepared image directory: %w", err)
	}
	digests := make(map[string]struct{})
	err := filepath.WalkDir(s.paths.ImagesDir(), func(path string, entry os.DirEntry, walkErr error) error {
		if errors.Is(walkErr, os.ErrNotExist) {
			return nil
		}
		if walkErr != nil {
			return walkErr
		}
		if entry.IsDir() || entry.Name() != imageMetadataFile {
			return nil
		}
		record, ready, err := s.readyRecordAt(path)
		if err != nil || !ready {
			return err
		}
		digests[record.Digest] = struct{}{}
		return nil
	})
	if err != nil {
		return nil, err
	}
	result := make([]string, 0, len(digests))
	for digest := range digests {
		result = append(result, digest)
	}
	sort.Strings(result)
	return result, nil
}

func (s *Store) readyRecordAt(path string) (Record, bool, error) {
	data, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		return Record{}, false, nil
	}
	if err != nil {
		return Record{}, false, fmt.Errorf("read prepared image metadata %s: %w", path, err)
	}
	record := Record{}
	if err := json.Unmarshal(data, &record); err != nil {
		s.logger.Error("a prepared image record cannot be decoded; the image is not offered", "path", path, "error", err)
		return Record{}, false, nil
	}
	if record.Status != StatusReady {
		return record, false, nil
	}
	platform, err := imageref.ParsePlatform(record.Platform)
	if err != nil {
		s.logger.Error("a prepared image record names an invalid platform; the image is not offered", "path", path, "error", err)
		return Record{}, false, nil
	}
	if _, err := s.validateReady(record, platform); err != nil {
		s.logger.Debug("prepared image metadata is not ready", "path", path, "error", err)
		return record, false, nil
	}
	return record, true, nil
}

func (s *Store) unlinkReference(imageRef string) error {
	ref, err := imageref.ParseReference(imageRef)
	if err != nil {
		return err
	}

	if ref.IsDigest() {
		return fileio.Remove(s.paths.ImageDigestAliasLink(ref.Repository(), ref.DigestHex()), "image digest alias link")
	}
	if ref.Tag() != "" {
		return os.Remove(s.paths.ImageTagLink(ref.Repository(), ref.Tag()))
	}
	return nil
}

func (s *Store) LinkTag(repository, tag, digestHexValue string) error {
	return writeReferenceLink(s.paths.ImageTagLink(repository, tag), digestHexValue)
}

func (s *Store) linkReference(reference string, record Record) error {
	if tag := imageref.TagFromReference(reference); tag != "" {
		return s.LinkTag(record.Repository, tag, record.DigestHex())
	}
	ref, err := imageref.ParseReference(reference)
	if err != nil {
		return err
	}
	if !ref.IsDigest() || ref.DigestHex() == record.DigestHex() {
		return nil
	}
	return writeReferenceLink(s.paths.ImageDigestAliasLink(record.Repository, ref.DigestHex()), record.DigestHex())
}

func writeReferenceLink(link, digestHexValue string) error {
	if err := os.MkdirAll(filepath.Dir(link), fileio.SharedDirectory); err != nil {
		return fmt.Errorf("create image reference directory: %w", err)
	}
	if err := fileio.ReplaceSymlink(digestHexValue, link); err != nil {
		return fmt.Errorf("write image reference link: %w", err)
	}
	if err := fileio.SyncParent(link); err != nil {
		return fmt.Errorf("commit image reference link: %w", err)
	}
	return nil
}

func (s *Store) cachedReady(imageRef, platform string) (Record, error) {
	record, err := s.ReadReference(imageRef)
	if err != nil {
		return Record{}, err
	}
	wanted, err := imageref.ResolvePlatform(platform)
	if err != nil {
		return Record{}, err
	}
	return s.validateReady(record, wanted)
}

func (s *Store) cachedDigest(repository, digest string, platform imageref.Platform) (Record, error) {
	record, err := s.Read(repository, digest)
	if err != nil {
		return Record{}, err
	}
	return s.validateReady(record, platform)
}

func (s *Store) validateReady(record Record, wanted imageref.Platform) (Record, error) {
	if record.Status != StatusReady {
		return Record{}, fmt.Errorf("image %s is %s, not ready: %w", record.Digest, record.Status, os.ErrNotExist)
	}
	actual, err := imageref.ParsePlatform(record.Platform)
	if err != nil {
		return Record{}, fmt.Errorf("cached image %s has invalid platform: %w", record.Digest, err)
	}
	if !wanted.Matches(actual) {
		return Record{}, fmt.Errorf("cached image platform is %s, requested %s: %w", actual, wanted, imageref.ErrInvalidPlatform)
	}
	diskPath := s.paths.ImageDisk(record.Repository, record.DigestHex())
	info, err := os.Stat(diskPath)
	if err != nil {
		return Record{}, fmt.Errorf("stat prepared rootfs disk: %w", err)
	}
	if !info.Mode().IsRegular() || info.Size() == 0 {
		return Record{}, fmt.Errorf("prepared rootfs disk %s is not a non-empty regular file: %w", diskPath, os.ErrNotExist)
	}
	return record, nil
}

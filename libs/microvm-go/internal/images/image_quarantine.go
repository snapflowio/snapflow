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
	"errors"
	"fmt"
	"os"

	"github.com/snapflowio/microvm-go/internal/images/imageref"
)

var errCorruptMetadata = errors.New("image metadata is corrupt")

func (s *Store) quarantine(imageRef string, protected map[string]bool) error {
	ref, err := imageref.ParseReference(imageRef)
	if err != nil {
		return err
	}
	s.releases.Lock()
	defer s.releases.Unlock()
	digestHexValue, err := s.referencedDigest(ref)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if err := s.removeReference(ref); err != nil {
		return fmt.Errorf("remove reference to corrupt image %s: %w", imageRef, err)
	}
	if _, err := s.removeDigest(ref.Repository(), digestHexValue, protected); err != nil {
		return fmt.Errorf("remove corrupt image %s: %w", imageRef, err)
	}
	return nil
}

func (s *Store) referencedDigest(ref imageref.Reference) (string, error) {
	if !ref.IsDigest() && ref.Tag() == "" {
		return "", os.ErrNotExist
	}
	link := s.paths.ImageTagLink(ref.Repository(), ref.Tag())
	if ref.IsDigest() {
		_, err := os.Lstat(s.paths.ImageMetadata(ref.Repository(), ref.DigestHex()))
		if err == nil {
			return ref.DigestHex(), nil
		}
		if !errors.Is(err, os.ErrNotExist) {
			return "", fmt.Errorf("inspect image metadata: %w", err)
		}
		link = s.paths.ImageDigestAliasLink(ref.Repository(), ref.DigestHex())
	}
	target, err := os.Readlink(link)
	if errors.Is(err, os.ErrNotExist) {
		return "", os.ErrNotExist
	}
	if err != nil {
		return "", fmt.Errorf("read image reference link: %w", err)
	}
	return target, nil
}

func (s *Store) removeReference(ref imageref.Reference) error {
	link := s.paths.ImageTagLink(ref.Repository(), ref.Tag())
	if ref.IsDigest() {
		link = s.paths.ImageDigestAliasLink(ref.Repository(), ref.DigestHex())
	}
	if err := os.Remove(link); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err
	}
	return nil
}

func (s *Store) removeDigest(repository, digestHexValue string, protected map[string]bool) (bool, error) {
	digestDir := s.paths.ImageDigestDir(repository, digestHexValue)
	if s.retained(digestDir, digestHexValue, protected) {
		return false, nil
	}
	if err := os.RemoveAll(digestDir); err != nil {
		return false, fmt.Errorf("remove image %s: %w", digestDir, err)
	}
	held, err := s.digestHeld(digestHexValue)
	if err != nil || held {
		return true, err
	}
	if err := s.layout.Remove(digestHexValue); err != nil {
		return true, fmt.Errorf("remove cached layers of image %s: %w", digestDir, err)
	}
	return true, nil
}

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

package imagecache

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"

	"github.com/snapflowio/microvm-go/internal/atomicfile"
	"github.com/snapflowio/microvm-go/internal/filemode"
	"github.com/snapflowio/microvm-go/types"
)

const (
	anonymousEntitlement  = "anonymous"
	entitlementKeyBytes   = 32
	entitlementFieldBreak = "\x00"
)

var ErrImageAccessDenied = errors.New("the registry did not authorize these credentials for the cached image")

func (s *ImageStore) authorizeCached(ctx context.Context, imageRef string, registry *types.Registry, platform string, record ImageRecord) (bool, error) {
	entitled, err := s.entitled(registry, record)
	if err != nil || entitled {
		return entitled, err
	}
	metadata, err := InspectImage(ctx, s.guard, imageRef, registry, platform)
	if err != nil {
		return false, fmt.Errorf("%w: %w", ErrImageAccessDenied, err)
	}
	if metadata.Repository != record.Repository || metadata.Digest != record.Digest {
		return false, nil
	}
	return true, s.entitle(registry, record.Repository, record.Digest)
}

func (s *ImageStore) entitled(registry *types.Registry, record ImageRecord) (bool, error) {
	identity, err := s.credentialIdentity(registry)
	if err != nil {
		return false, err
	}
	return slices.Contains(record.Entitlements, identity), nil
}

func (s *ImageStore) entitle(registry *types.Registry, repository, digest string) error {
	identity, err := s.credentialIdentity(registry)
	if err != nil {
		return err
	}
	s.releases.RLock()
	defer s.releases.RUnlock()
	s.entitlementsMu.Lock()
	defer s.entitlementsMu.Unlock()
	record, err := s.Read(repository, digest)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return err
	}
	if slices.Contains(record.Entitlements, identity) {
		return nil
	}
	record.Entitlements = append(record.Entitlements, identity)
	return s.Write(record)
}

func (s *ImageStore) credentialIdentity(registry *types.Registry) (string, error) {
	if registry == nil || (registry.Username == "" && registry.Password == "") {
		return anonymousEntitlement, nil
	}
	key, err := s.entitlementKey()
	if err != nil {
		return "", err
	}
	mac := hmac.New(sha256.New, key)
	for _, field := range []string{registry.URL, registry.Username, registry.Password} {
		if _, err := mac.Write([]byte(field + entitlementFieldBreak)); err != nil {
			return "", fmt.Errorf("derive the registry credential identity: %w", err)
		}
	}
	return hex.EncodeToString(mac.Sum(nil)), nil
}

func (s *ImageStore) entitlementKey() ([]byte, error) {
	s.entitlementKeyMu.Lock()
	defer s.entitlementKeyMu.Unlock()
	if s.entitlementSecret != nil {
		return s.entitlementSecret, nil
	}
	path := s.paths.SystemImageEntitlementKey()
	key, err := os.ReadFile(path)
	if errors.Is(err, os.ErrNotExist) {
		key, err = createEntitlementKey(path)
	}
	if err != nil {
		return nil, fmt.Errorf("load the image entitlement key: %w", err)
	}
	if len(key) != entitlementKeyBytes {
		return nil, fmt.Errorf("image entitlement key %s has %d bytes, expected %d", path, len(key), entitlementKeyBytes)
	}
	s.entitlementSecret = key
	return key, nil
}

func createEntitlementKey(path string) ([]byte, error) {
	key := make([]byte, entitlementKeyBytes)
	if _, err := rand.Read(key); err != nil {
		return nil, fmt.Errorf("generate the image entitlement key: %w", err)
	}
	if err := os.MkdirAll(filepath.Dir(path), filemode.PrivateDirectory); err != nil {
		return nil, fmt.Errorf("create the image entitlement key directory: %w", err)
	}
	if err := atomicfile.Replace(path, key, filemode.PrivateFile); err != nil {
		return nil, err
	}
	return key, atomicfile.Commit(path)
}

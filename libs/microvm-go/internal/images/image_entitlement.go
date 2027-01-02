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

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/fileio"
	"github.com/snapflowio/microvm-go/internal/images/ociregistry"
)

const (
	anonymousEntitlement  = "anonymous"
	entitlementKeyBytes   = 32
	entitlementFieldBreak = "\x00"

	maximumImageEntitlements = 32
)

var ErrAccessDenied = errors.New("the registry did not authorize these credentials for the cached image")

func (s *Store) authorizeCached(ctx context.Context, imageRef string, registry *microvm.Registry, platform string, record Record) (bool, error) {
	entitled, err := s.entitled(registry, record)
	if err != nil || entitled {
		return entitled, err
	}
	metadata, err := ociregistry.Inspect(ctx, s.guard, imageRef, registry, platform)
	if err != nil {
		return false, fmt.Errorf("%w: %w", ErrAccessDenied, err)
	}
	if metadata.Repository != record.Repository || metadata.Digest != record.Digest {
		return false, nil
	}
	return true, s.entitle(registry, record.Repository, record.Digest)
}

func (s *Store) entitled(registry *microvm.Registry, record Record) (bool, error) {
	identity, err := s.credentialIdentity(registry)
	if err != nil {
		return false, err
	}
	return slices.Contains(record.Entitlements, identity), nil
}

func (s *Store) entitle(registry *microvm.Registry, repository, digest string) error {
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
	if index := slices.Index(record.Entitlements, identity); index >= 0 {
		if index == len(record.Entitlements)-1 {
			return nil
		}
		record.Entitlements = slices.Delete(record.Entitlements, index, index+1)
	}
	record.Entitlements = append(record.Entitlements, identity)
	record.Entitlements = record.Entitlements[max(0, len(record.Entitlements)-maximumImageEntitlements):]
	return s.Write(record)
}

func (s *Store) credentialIdentity(registry *microvm.Registry) (string, error) {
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

func (s *Store) entitlementKey() ([]byte, error) {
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
	if err := os.MkdirAll(filepath.Dir(path), fileio.PrivateDirectory); err != nil {
		return nil, fmt.Errorf("create the image entitlement key directory: %w", err)
	}
	if err := fileio.WriteAtomic(path, key, fileio.PrivateFile); err != nil {
		return nil, err
	}
	return key, fileio.SyncPaths(path)
}

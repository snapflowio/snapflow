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

package jail

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/internal/fileio"
)

const (
	uidFirst         = uint32(0x70000000)
	uidLast          = uint32(0x7FFDFFFF)
	uidRange         = uidLast - uidFirst + 1
	maxProbes        = 1 << 16
	claimFileMode    = 0o600
	claimDirectory   = 0o700
	decimalBase      = 10
	uidBits          = 32
	claimCreateFlags = os.O_CREATE | os.O_EXCL | os.O_WRONLY
	claimTrimCutset  = " \n"
)

type Identity struct {
	UID uint32
	GID uint32
}

type IdentityRegistry struct {
	directory string

	mu         sync.Mutex
	owners     map[uint32]string
	byInstance map[string]uint32
}

func OpenIdentityRegistry(directory string) (*IdentityRegistry, error) {
	if err := os.MkdirAll(directory, claimDirectory); err != nil {
		return nil, fmt.Errorf("create the VMM identity registry: %w", err)
	}
	entries, err := os.ReadDir(directory)
	if err != nil {
		return nil, fmt.Errorf("list the VMM identity registry: %w", err)
	}
	registry := &IdentityRegistry{directory: directory, owners: make(map[uint32]string), byInstance: make(map[string]uint32)}
	for _, entry := range entries {
		uid, ok := claimedUID(entry.Name())
		if !ok || !entry.Type().IsRegular() {
			continue
		}
		data, err := os.ReadFile(filepath.Join(directory, entry.Name()))
		if err != nil {
			return nil, fmt.Errorf("read VMM identity claim %s: %w", entry.Name(), err)
		}
		owner := strings.Trim(string(data), claimTrimCutset)
		registry.owners[uid] = owner
		if owner != "" {
			registry.byInstance[owner] = uid
		}
	}
	return registry, nil
}

func claimedUID(name string) (uint32, bool) {
	value, err := strconv.ParseUint(name, decimalBase, uidBits)
	if err != nil || uint32(value) < uidFirst || uint32(value) > uidLast {
		return 0, false
	}
	return uint32(value), true
}

func (registry *IdentityRegistry) Assign(instanceID string) (Identity, error) {
	identifier, err := uuid.Parse(instanceID)
	if err != nil {
		return Identity{}, fmt.Errorf("parse jail identity: %w", err)
	}
	registry.mu.Lock()
	defer registry.mu.Unlock()
	if uid, assigned := registry.byInstance[instanceID]; assigned {
		return Identity{UID: uid, GID: uid}, nil
	}
	start := binary.BigEndian.Uint32(identifier[:4]) % uidRange
	for probe := range uint32(maxProbes) {
		uid := uidFirst + (start+probe)%uidRange
		if _, taken := registry.owners[uid]; taken {
			continue
		}
		claimed, err := registry.claim(uid, instanceID)
		if err != nil {
			return Identity{}, err
		}
		if claimed {
			return Identity{UID: uid, GID: uid}, nil
		}
	}
	return Identity{}, fmt.Errorf("no free VMM identity after %d probes", maxProbes)
}

func (registry *IdentityRegistry) claim(uid uint32, instanceID string) (bool, error) {
	path := registry.claimPath(uid)
	file, err := os.OpenFile(path, claimCreateFlags, claimFileMode)
	if errors.Is(err, fs.ErrExist) {
		registry.owners[uid] = ""
		return false, nil
	}
	if err != nil {
		return false, fmt.Errorf("claim VMM identity %d: %w", uid, err)
	}
	_, writeErr := file.WriteString(instanceID)
	syncErr := file.Sync()
	if err := errors.Join(writeErr, syncErr, file.Close()); err != nil {
		return false, errors.Join(fmt.Errorf("record VMM identity %d: %w", uid, err), os.Remove(path))
	}
	registry.owners[uid] = instanceID
	registry.byInstance[instanceID] = uid
	return true, nil
}

func (registry *IdentityRegistry) Release(instanceID string) error {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	uid, assigned := registry.byInstance[instanceID]
	if !assigned {
		return nil
	}
	return registry.releaseLocked(uid)
}

func (registry *IdentityRegistry) Reassign(from, to string) error {
	if err := uuid.Validate(to); err != nil {
		return fmt.Errorf("parse jail identity: %w", err)
	}
	registry.mu.Lock()
	defer registry.mu.Unlock()
	uid, assigned := registry.byInstance[from]
	if !assigned {
		return fmt.Errorf("instance %s holds no VMM identity", from)
	}
	if _, taken := registry.byInstance[to]; taken {
		return fmt.Errorf("instance %s already holds a VMM identity", to)
	}
	path := registry.claimPath(uid)
	if err := fileio.WriteAtomic(path, []byte(to), claimFileMode); err != nil {
		return fmt.Errorf("reassign VMM identity %d: %w", uid, err)
	}
	if err := fileio.SyncParent(path); err != nil {
		return fmt.Errorf("commit reassigned VMM identity %d: %w", uid, err)
	}
	registry.owners[uid] = to
	delete(registry.byInstance, from)
	registry.byInstance[to] = uid
	return nil
}

func (registry *IdentityRegistry) Retain(alive func(instanceID string) bool) error {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	var failures []error
	for uid, owner := range registry.owners {
		if owner != "" && alive(owner) {
			continue
		}
		failures = append(failures, registry.releaseLocked(uid))
	}
	return errors.Join(failures...)
}

func (registry *IdentityRegistry) releaseLocked(uid uint32) error {
	if err := os.Remove(registry.claimPath(uid)); err != nil && !errors.Is(err, fs.ErrNotExist) {
		return fmt.Errorf("release VMM identity %d: %w", uid, err)
	}
	delete(registry.byInstance, registry.owners[uid])
	delete(registry.owners, uid)
	return nil
}

func (registry *IdentityRegistry) claimPath(uid uint32) string {
	return filepath.Join(registry.directory, strconv.FormatUint(uint64(uid), decimalBase))
}

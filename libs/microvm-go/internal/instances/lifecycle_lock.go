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

package instances

import (
	"context"
	"errors"
	"os"

	"github.com/snapflowio/microvm-go/internal/instancestore"
)

func (m *Manager) lockInstanceMutation(ctx context.Context, instanceID string) (*lockGuard, error) {
	for {
		guard, peerID, err := m.lockInstanceOrFindPeer(ctx, instanceID)
		if err != nil || peerID == "" {
			return guard, err
		}
		pairGuard, err := m.lockLinkedPair(ctx, instanceID, peerID)
		if err != nil || pairGuard != nil {
			return pairGuard, err
		}
	}
}

func (m *Manager) lockInstanceOrFindPeer(ctx context.Context, instanceID string) (*lockGuard, string, error) {
	guard, err := m.lifecycle.Lock(ctx, instanceID)
	if err != nil {
		return nil, "", err
	}
	metadata, err := instancestore.Read(m.paths, instanceID)
	if errors.Is(err, os.ErrNotExist) {
		return guard, "", nil
	}
	if err != nil {
		guard.Release()
		return nil, "", err
	}
	if metadata.LinkedPeer == nil {
		return guard, "", nil
	}
	guard.Release()
	return nil, metadata.LinkedPeer.InstanceID, nil
}

func (m *Manager) lockLinkedPair(ctx context.Context, instanceID, peerID string) (*lockGuard, error) {
	guard, err := m.lifecycle.LockMany(ctx, instanceID, peerID)
	if err != nil {
		return nil, err
	}
	current, err := instancestore.Read(m.paths, instanceID)
	if err != nil {
		guard.Release()
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, err
	}
	if current.LinkedPeer != nil && current.LinkedPeer.InstanceID == peerID {
		return guard, nil
	}
	guard.Release()
	return nil, nil
}

func (m *Manager) lockForkMutation(ctx context.Context, sourceID, targetID string) (*lockGuard, error) {
	return m.lifecycle.LockMany(ctx, sourceID, targetID)
}

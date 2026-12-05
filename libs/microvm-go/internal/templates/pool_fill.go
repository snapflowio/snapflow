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
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/internal/admission"
)

func (pool *Pool) Fill(ctx context.Context) {
	if !pool.enabled() {
		return
	}
	for {
		released := pool.cache.admission.Released()
		for pool.fillOne(ctx) {
		}
		select {
		case <-ctx.Done():
			return
		case <-released:
		case <-pool.changed:
		}
	}
}

func (pool *Pool) fillOne(ctx context.Context) bool {
	if ctx.Err() != nil || !pool.cache.admission.Idle() {
		return false
	}
	for _, candidate := range pool.unfilled() {
		if !pool.cache.admission.Fits(pool.resources(candidate.key)) {
			continue
		}
		seedID, err := pool.cache.storedSeed(ctx, candidate.keyID, candidate.key)
		if errors.Is(err, ErrNotPrepared) {
			continue
		}
		if err != nil {
			pool.cache.logger.WarnContext(ctx, "could not inspect a runtime template for its pool", "template_key", candidate.keyID, "error", err)
			pool.withdraw(candidate.keyID)
			continue
		}
		return pool.addMember(ctx, candidate.keyID, candidate.key, seedID)
	}
	return false
}

func (pool *Pool) addMember(ctx context.Context, keyID string, key Key, seedID string) bool {
	startedAt := time.Now()
	member, err := pool.preparer.PrepareMember(ctx, keyID, key, seedID)
	if err != nil {
		if !admission.IsInsufficient(err) {
			pool.withdraw(keyID)
		}
		pool.cache.logger.WarnContext(ctx, "could not fill the runtime template pool", "template_key", keyID, "error", err)
		return false
	}
	pool.cache.admission.BeginPreemptible(member.ID, func() { pool.reclaimMember(ctx, member.ID) })
	if !pool.add(keyID, member) {
		pool.cache.admission.EndPreemptible(member.ID)
		pool.discardMember(ctx, member.ID)
		return false
	}
	pool.cache.logger.InfoContext(ctx, "runtime template pool member ready",
		"template_key", keyID,
		"instance_id", member.ID,
		"total_ms", time.Since(startedAt).Milliseconds(),
	)
	return true
}

func (pool *Pool) resources(key Key) admission.Resources {
	return admission.Footprint(key.CPUVCPUs, key.MemoryGiB, key.StorageGiB, 0).WithNetwork(pool.cache.networked)
}

func (pool *Pool) reclaimMember(ctx context.Context, memberID string) {
	pool.background.Go(func() {
		defer pool.cache.admission.EndPreemptible(memberID)
		pool.remove(memberID)
		if err := pool.destroyMember(ctx, memberID); err != nil {
			pool.cache.logger.WarnContext(ctx, "could not reclaim a runtime template pool member", "instance_id", memberID, "error", err)
		}
	})
}

func (pool *Pool) Discard(ctx context.Context, keyID string) {
	for _, member := range pool.forget(keyID) {
		if pool.cache.admission.WithdrawPreemptible(member.ID) {
			pool.discardMember(ctx, member.ID)
		}
	}
}

func (pool *Pool) Drain(ctx context.Context) error {
	var destroyed sync.WaitGroup
	var failures []error
	var failuresMu sync.Mutex
	for _, member := range pool.drain() {
		if !pool.cache.admission.WithdrawPreemptible(member.ID) {
			continue
		}
		destroyed.Go(func() {
			if err := pool.cache.instances.Destroy(ctx, member.ID); err != nil {
				failuresMu.Lock()
				failures = append(failures, fmt.Errorf("destroy runtime template pool member %s: %w", member.ID, err))
				failuresMu.Unlock()
			}
		})
	}
	destroyed.Wait()
	return errors.Join(failures...)
}

func (pool *Pool) discardMember(ctx context.Context, memberID string) {
	if err := pool.destroyMember(ctx, memberID); err != nil {
		pool.cache.logger.WarnContext(ctx, "could not discard a runtime template pool member", "instance_id", memberID, "error", err)
	}
}

func (pool *Pool) destroyMember(ctx context.Context, memberID string) error {
	return pool.cache.instances.Destroy(context.WithoutCancel(ctx), memberID)
}

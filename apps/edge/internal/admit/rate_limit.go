// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package admit

import (
	"container/list"
	"hash/maphash"
	"net/netip"
	"sync"
	"sync/atomic"
	"time"

	"golang.org/x/time/rate"
)

const (
	sourceBucketShards = 64
	tokenCost          = 1
)

type protocolRate struct {
	global    *rate.Limiter
	source    *sourceBucketStore[netip.Addr]
	perSource rate.Limit
	burst     int
}

func newProtocolRate(
	sourceEntries int,
	perSourceRate int,
	perSourceBurst int,
	globalRate int,
	globalBurst int,
) *protocolRate {
	return &protocolRate{
		global:    rate.NewLimiter(rate.Limit(globalRate), globalBurst),
		source:    newSourceBucketStore[netip.Addr](sourceEntries, sourceIdleTTL),
		perSource: rate.Limit(perSourceRate),
		burst:     perSourceBurst,
	}
}

func (limit *protocolRate) allow(source netip.Addr, perSource bool, now time.Time) bool {
	return (!perSource || limit.source.allow(source, limit.perSource, limit.burst, now)) &&
		limit.global.AllowN(now, tokenCost)
}

func (limit *protocolRate) prune(now time.Time) {
	limit.source.prune(now)
}

func (limit *protocolRate) size() int {
	return limit.source.size()
}

func (limit *protocolRate) evictions() uint64 {
	return limit.source.evictions.Load()
}

type sourceBucketStore[K comparable] struct {
	shards    []sourceBucketShard[K]
	seed      maphash.Seed
	idleTTL   time.Duration
	evictions atomic.Uint64
}

type sourceBucketShard[K comparable] struct {
	mu       sync.Mutex
	entries  map[K]*sourceBucketEntry
	recency  list.List
	capacity int
}

type sourceBucketEntry struct {
	limiter  *rate.Limiter
	lastSeen time.Time
	element  *list.Element
}

func newSourceBucketStore[K comparable](maxEntries int, idleTTL time.Duration) *sourceBucketStore[K] {
	shardCount := min(sourceBucketShards, maxEntries)
	store := &sourceBucketStore[K]{
		shards:  make([]sourceBucketShard[K], shardCount),
		seed:    maphash.MakeSeed(),
		idleTTL: idleTTL,
	}
	baseCapacity := maxEntries / shardCount
	remainder := maxEntries % shardCount
	for index := range store.shards {
		capacity := baseCapacity
		if index < remainder {
			capacity++
		}
		store.shards[index] = sourceBucketShard[K]{
			entries:  make(map[K]*sourceBucketEntry, capacity),
			capacity: capacity,
		}
	}
	return store
}

func (store *sourceBucketStore[K]) allow(key K, perSecond rate.Limit, burst int, now time.Time) bool {
	shard := &store.shards[maphash.Comparable(store.seed, key)%uint64(len(store.shards))]
	shard.mu.Lock()
	defer shard.mu.Unlock()
	entry := shard.entries[key]
	if entry == nil {
		if len(shard.entries) >= shard.capacity && shard.evictOldest() {
			store.evictions.Add(1)
		}
		entry = &sourceBucketEntry{
			limiter: rate.NewLimiter(perSecond, burst),
			element: shard.recency.PushFront(key),
		}
		shard.entries[key] = entry
	} else {
		shard.recency.MoveToFront(entry.element)
		if entry.limiter.Limit() != perSecond {
			entry.limiter.SetLimitAt(now, perSecond)
		}
		if entry.limiter.Burst() != burst {
			entry.limiter.SetBurstAt(now, burst)
		}
	}
	entry.lastSeen = now
	return entry.limiter.AllowN(now, tokenCost)
}

func (shard *sourceBucketShard[K]) evictOldest() bool {
	oldest := shard.recency.Back()
	if oldest == nil {
		return false
	}
	if oldestKey, valid := oldest.Value.(K); valid {
		delete(shard.entries, oldestKey)
	}
	shard.recency.Remove(oldest)
	return true
}

func (store *sourceBucketStore[K]) prune(now time.Time) {
	for index := range store.shards {
		shard := &store.shards[index]
		shard.mu.Lock()
		shard.pruneIdle(now, store.idleTTL)
		shard.mu.Unlock()
	}
}

func (shard *sourceBucketShard[K]) pruneIdle(now time.Time, idleTTL time.Duration) {
	for {
		oldest := shard.recency.Back()
		if oldest == nil {
			return
		}
		key, valid := oldest.Value.(K)
		if !valid {
			shard.recency.Remove(oldest)
			continue
		}
		entry := shard.entries[key]
		if entry != nil && now.Sub(entry.lastSeen) <= idleTTL {
			return
		}
		delete(shard.entries, key)
		shard.recency.Remove(oldest)
	}
}

func (store *sourceBucketStore[K]) size() int {
	total := 0
	for index := range store.shards {
		shard := &store.shards[index]
		shard.mu.Lock()
		total += len(shard.entries)
		shard.mu.Unlock()
	}
	return total
}

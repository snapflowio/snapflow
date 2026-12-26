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

package usernet

import (
	"maps"
	"time"

	"golang.org/x/time/rate"
)

type expiringSet[K comparable] struct {
	expiries map[K]time.Time
	lifetime time.Duration
	capacity int
}

func newExpiringSet[K comparable](lifetime time.Duration, capacity int) expiringSet[K] {
	return expiringSet[K]{expiries: make(map[K]time.Time), lifetime: lifetime, capacity: capacity}
}

func (set expiringSet[K]) add(key K, now time.Time) {
	if expiry, held := set.expiries[key]; !held || !expiry.After(now) {
		set.renew(key, now)
	}
}

func (set expiringSet[K]) renew(key K, now time.Time) {
	if _, held := set.expiries[key]; held || len(set.expiries) < set.capacity {
		set.expiries[key] = now.Add(set.lifetime)
	}
}

func (set expiringSet[K]) expire(now time.Time) {
	maps.DeleteFunc(set.expiries, func(_ K, expiry time.Time) bool { return !expiry.After(now) })
}

type keyedRate[K comparable] struct {
	keys    expiringSet[K]
	buckets map[K]*rate.Limiter
	limit   rate.Limit
	burst   int
}

func newKeyedRate[K comparable](limit rate.Limit, burst int, lifetime time.Duration, capacity int) keyedRate[K] {
	return keyedRate[K]{keys: newExpiringSet[K](lifetime, capacity), buckets: make(map[K]*rate.Limiter), limit: limit, burst: burst}
}

func (meter keyedRate[K]) exceeds(key K, now time.Time) bool {
	meter.keys.renew(key, now)
	if _, held := meter.keys.expiries[key]; !held {
		return false
	}
	bucket, known := meter.buckets[key]
	if !known {
		bucket = rate.NewLimiter(meter.limit, meter.burst)
		meter.buckets[key] = bucket
	}
	return !bucket.AllowN(now, 1)
}

func (meter keyedRate[K]) expire(now time.Time) {
	meter.keys.expire(now)
	maps.DeleteFunc(meter.buckets, func(key K, _ *rate.Limiter) bool {
		_, held := meter.keys.expiries[key]
		return !held
	})
}

func configureRate(bucket *rate.Limiter, limit rate.Limit, burst int) {
	if bucket.Limit() != limit {
		bucket.SetLimit(limit)
	}
	if bucket.Burst() != burst {
		bucket.SetBurst(burst)
	}
}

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

package transport

import (
	"context"
	"errors"
	"fmt"
	"net/netip"
	"sync"

	"github.com/snapflowio/tunnel-go/sourceip"
)

const (
	maxConcurrentHandshakes = 256
	maxHandshakesPerSource  = 8
)

var errHandshakeCapacity = errors.New("tunnel handshake capacity reached")

type handshakeLimiter struct {
	slots     chan struct{}
	mu        sync.Mutex
	perSource map[netip.Addr]int
}

type handshakeSlot struct {
	limiter *handshakeLimiter
	source  netip.Addr
	once    sync.Once
}

type handshakeSlotContextKey struct{}

func newHandshakeLimiter() *handshakeLimiter {
	return &handshakeLimiter{
		slots:     make(chan struct{}, maxConcurrentHandshakes),
		perSource: make(map[netip.Addr]int),
	}
}

func (limiter *handshakeLimiter) reserve(remoteAddress string) (*handshakeSlot, error) {
	address, err := netip.ParseAddrPort(remoteAddress)
	if err != nil {
		return nil, fmt.Errorf("parse tunnel client address: %w", err)
	}
	source := sourceip.Key(address.Addr())
	limiter.mu.Lock()
	defer limiter.mu.Unlock()
	if limiter.perSource[source] >= maxHandshakesPerSource {
		return nil, errHandshakeCapacity
	}
	select {
	case limiter.slots <- struct{}{}:
		limiter.perSource[source]++
		return &handshakeSlot{limiter: limiter, source: source}, nil
	default:
		return nil, errHandshakeCapacity
	}
}

func (limiter *handshakeLimiter) reserveContext(
	parent context.Context,
	remoteAddress string,
) (context.Context, error) {
	slot, err := limiter.reserve(remoteAddress)
	if err != nil {
		return nil, err
	}
	ctx := context.WithValue(parent, handshakeSlotContextKey{}, slot)
	context.AfterFunc(ctx, slot.release)
	return ctx, nil
}

func (slot *handshakeSlot) release() {
	slot.once.Do(func() {
		limiter := slot.limiter
		limiter.mu.Lock()
		defer limiter.mu.Unlock()
		if count := limiter.perSource[slot.source]; count <= 1 {
			delete(limiter.perSource, slot.source)
		} else {
			limiter.perSource[slot.source] = count - 1
		}
		<-limiter.slots
	})
}

func (session *Session) releaseHandshakeSlot() {
	if slot, held := session.Context().Value(handshakeSlotContextKey{}).(*handshakeSlot); held {
		slot.release()
	}
}

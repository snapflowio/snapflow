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
	"context"
	"errors"
	"log/slog"
	"net/netip"
	"sync"

	"golang.org/x/time/rate"
)

var ErrSandboxUnknown = errors.New("the sandbox network does not exist")

type RouterConfig struct {
	ResolverSocket string
	Echo           EchoFunc
	Logger         *slog.Logger
}

type Router struct {
	resolver string
	echo     EchoFunc
	logger   *slog.Logger
	upload   *rate.Limiter

	mu        sync.RWMutex
	sandboxes map[string]*Sandbox
	transits  map[netip.Addr]*Sandbox
}

func NewRouter(config RouterConfig) *Router {
	return &Router{
		resolver: config.ResolverSocket, echo: config.Echo, logger: config.Logger, upload: newShaper(),
		sandboxes: make(map[string]*Sandbox), transits: make(map[netip.Addr]*Sandbox),
	}
}

func (r *Router) configure(ctx context.Context, request SandboxRequest) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if existing, known := r.sandboxes[request.Name]; known {
		existing.configure(request)
		return nil
	}
	created, err := newSandbox(ctx, r, request)
	if err != nil {
		return err
	}
	r.sandboxes[request.Name] = created
	r.transits[request.Sandbox.TransitIP] = created
	return nil
}

func (r *Router) remove(name string) error {
	r.mu.Lock()
	removed, known := r.sandboxes[name]
	if !known {
		r.mu.Unlock()
		return nil
	}
	delete(r.sandboxes, name)
	for address, sandbox := range r.transits {
		if sandbox == removed {
			delete(r.transits, address)
		}
	}
	r.mu.Unlock()
	return removed.close()
}

func (r *Router) sandbox(name string) (*Sandbox, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	found, known := r.sandboxes[name]
	if !known {
		return nil, ErrSandboxUnknown
	}
	return found, nil
}

func (r *Router) byTransitAddress(address netip.Addr) (*Sandbox, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	found, known := r.transits[address]
	return found, known
}

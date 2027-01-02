// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the license at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package network

import (
	"context"
	"errors"
	"fmt"
	"net/netip"

	"github.com/snapflowio/microvm-go/internal/network/netpolicy"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/snapflowio/microvm-go/internal/network/shaping"
	"github.com/vishvananda/netlink"
	"github.com/vishvananda/netns"
)

func (m *Manager) enforceBinding(_ context.Context, binding PolicyBinding, peers []netip.Addr) error {
	ns, err := netns.GetFromName(binding.Namespace)
	if err != nil {
		return fmt.Errorf("open network namespace %s: %w", binding.Namespace, err)
	}
	defer ns.Close()
	return errors.Join(m.applySandboxRules(ns, binding, peers, true), m.applySandboxShaping(ns, binding))
}

func (m *Manager) applySandboxShaping(ns netns.NsHandle, binding PolicyBinding) error {
	handle, err := netlink.NewHandleAt(ns)
	if err != nil {
		return fmt.Errorf("open sandbox namespace netlink handle: %w", err)
	}
	defer handle.Close()
	m.mu.Lock()
	traffic := sandboxTrafficFor(m.traffic, binding.Policy)
	m.mu.Unlock()
	return shaping.ApplySandbox(handle, traffic)
}

func (m *Manager) applySandboxRules(ns netns.NsHandle, binding PolicyBinding, peers []netip.Addr, bound bool) error {
	sandbox, err := m.sandboxRules(binding, m.resolvedResetPending(binding.InstanceID))
	if err != nil {
		return err
	}
	sandbox.Peers = peers
	sandbox.StratumQueue = m.stratumQueue(binding.Namespace)
	if !bound {
		return nftrules.ApplyInstance(int(ns), sandbox)
	}
	revocation := m.updateResolvedPolicy(binding, sandbox.Policy.Allowed)
	sandbox.Policy.WithdrawnResolved = revocation.addresses
	if err := nftrules.ApplyInstance(int(ns), sandbox); err != nil {
		return err
	}
	if err := nftrules.RevokeFlows(int(ns), sandbox, revocation.resolved, revocation.withdrawn); err != nil {
		return err
	}
	m.settleRevocation(binding.InstanceID)
	return nil
}

func (m *Manager) admitResolved(binding PolicyBinding, entries []netpolicy.ResolvedAddress) error {
	ns, err := netns.GetFromName(binding.Namespace)
	if err != nil {
		return fmt.Errorf("open network namespace %s: %w", binding.Namespace, err)
	}
	defer ns.Close()
	return nftrules.AllowResolved(int(ns), entries)
}

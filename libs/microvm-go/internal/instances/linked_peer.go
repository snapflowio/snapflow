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
	"fmt"
	"net/netip"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/guestcontrol"
	"github.com/snapflowio/microvm-go/internal/images"
	"github.com/snapflowio/microvm-go/internal/instancestore"
	"github.com/snapflowio/microvm-go/internal/vm"
)

const (
	linkedPeerUpdateTimeout = 10 * time.Second
	aliasIDLength           = 12
	maxDNSLabelLength       = 63
)

var nonDNSLabelCharacters = regexp.MustCompile(`[^a-z0-9-]+`)

func (m *Manager) establishLinkedPeer(
	ctx context.Context,
	child *instancestore.Record,
	record images.Record,
) (func(context.Context) error, error) {
	peerID := child.RawRequest.LinkedPeerID
	if peerID == "" {
		return nil, nil
	}
	parent, err := m.readLinkablePeer(ctx, peerID, *child)
	if err != nil {
		return nil, err
	}

	previousParent := parent
	child.LinkedPeer = &instancestore.LinkedPeer{
		InstanceID:     parent.ID,
		TransitAddress: parent.Network.TransitInstance,
		Aliases:        networkAliases(parent.RawRequest.NetworkName, parent.ID),
	}
	parent.LinkedPeer = &instancestore.LinkedPeer{
		InstanceID:     child.ID,
		TransitAddress: child.Network.TransitInstance,
		Aliases:        networkAliases(child.RawRequest.NetworkName, child.ID),
	}

	rollback := func(rollbackCtx context.Context) error {
		return m.restoreLinkedPeer(rollbackCtx, previousParent, *child)
	}
	if err := m.allowLinkFromChild(ctx, *child, record); err != nil {
		child.LinkedPeer = nil
		return nil, err
	}
	if err := m.commitLinkToParent(ctx, parent, *child); err != nil {
		return nil, errors.Join(err, rollback(context.WithoutCancel(ctx)))
	}
	return rollback, nil
}

func (m *Manager) readLinkablePeer(ctx context.Context, peerID string, child instancestore.Record) (instancestore.Record, error) {
	parent, err := instancestore.Read(m.paths, peerID)
	if err != nil {
		return instancestore.Record{}, fmt.Errorf("read linked peer %s: %w", peerID, err)
	}
	if parent.State != microvm.StateStarted || !m.launcher.VM(vmSpec(parent)).Running(ctx) || !instanceHasNetwork(parent) {
		return instancestore.Record{}, fmt.Errorf("linked peer %s must be running with an active network", peerID)
	}
	if parent.LinkedPeer != nil {
		return instancestore.Record{}, fmt.Errorf("linked peer %s is already linked to %s", peerID, parent.LinkedPeer.InstanceID)
	}
	if !instanceHasNetwork(child) {
		return instancestore.Record{}, errors.New("linked instance requires an active network")
	}
	if _, err := netip.ParseAddr(parent.Network.TransitInstance); err != nil {
		return instancestore.Record{}, fmt.Errorf("validate linked peer transit address: %w", err)
	}
	if _, err := netip.ParseAddr(child.Network.TransitInstance); err != nil {
		return instancestore.Record{}, fmt.Errorf("validate linked instance transit address: %w", err)
	}
	return parent, nil
}

func (m *Manager) allowLinkFromChild(ctx context.Context, child instancestore.Record, record images.Record) error {
	if err := vm.WriteConfigDrive(vmSpec(child), record.ConfigDriveImage(), record.StopSignal); err != nil {
		return fmt.Errorf("write linked instance config drive: %w", err)
	}
	childPolicy, err := instanceEgressPolicy(child)
	if err != nil {
		return err
	}
	if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(child, childPolicy)); err != nil {
		return fmt.Errorf("allow linked peer from child: %w", err)
	}
	return nil
}

func (m *Manager) commitLinkToParent(ctx context.Context, parent, child instancestore.Record) error {
	parentPolicy, err := instanceEgressPolicy(parent)
	if err != nil {
		return err
	}
	if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(parent, parentPolicy)); err != nil {
		return fmt.Errorf("allow linked peer from parent: %w", err)
	}
	if err := m.writeInstance(child); err != nil {
		return fmt.Errorf("persist linked child: %w", err)
	}
	if err := m.writeInstance(parent); err != nil {
		return fmt.Errorf("persist linked parent: %w", err)
	}
	if err := m.applyGuestHosts(ctx, parent); err != nil {
		return fmt.Errorf("configure linked parent name resolution: %w", err)
	}
	return nil
}

func (m *Manager) restoreLinkedPeer(ctx context.Context, parent, child instancestore.Record) error {
	child.LinkedPeer = nil
	parent.LinkedPeer = nil
	childPolicy, childPolicyErr := instanceEgressPolicy(child)
	if childPolicyErr == nil {
		childPolicyErr = m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(child, childPolicy))
	}
	parentPolicy, parentPolicyErr := instanceEgressPolicy(parent)
	if parentPolicyErr == nil {
		parentPolicyErr = m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(parent, parentPolicy))
	}
	return errors.Join(
		annotate("restore child network policy", childPolicyErr),
		annotate("restore parent network policy", parentPolicyErr),
		annotate("clear linked parent hosts", m.applyGuestHosts(ctx, parent)),
		annotate("restore linked parent metadata", m.writeInstance(parent)),
	)
}

func (m *Manager) detachLinkedPeer(ctx context.Context, target *instancestore.Record) error {
	if target.LinkedPeer == nil {
		return nil
	}
	peer, err := instancestore.Read(m.paths, target.LinkedPeer.InstanceID)
	if err != nil {
		return fmt.Errorf("read linked peer before detach: %w", err)
	}
	if peer.LinkedPeer == nil || peer.LinkedPeer.InstanceID != target.ID {
		return errors.New("linked peer metadata is not reciprocal")
	}
	previousPeer := peer
	peer.LinkedPeer = nil
	policy, err := instanceEgressPolicy(peer)
	if err != nil {
		return err
	}
	if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(peer, policy)); err != nil {
		return fmt.Errorf("remove detached peer network permission: %w", err)
	}
	if peer.State == microvm.StateStarted && m.launcher.VM(vmSpec(peer)).Running(ctx) {
		if err := m.applyGuestHosts(ctx, peer); err != nil {
			rollbackPolicy, policyErr := instanceEgressPolicy(previousPeer)
			if policyErr == nil {
				policyErr = m.networks.ApplyEgressPolicy(context.WithoutCancel(ctx), instancePolicyBinding(previousPeer, rollbackPolicy))
			}
			return errors.Join(
				fmt.Errorf("remove detached peer name mapping: %w", err),
				annotate("restore linked peer network permission", policyErr),
			)
		}
	}
	if err := m.writeInstance(peer); err != nil {
		return fmt.Errorf("persist detached peer: %w", err)
	}
	target.LinkedPeer = nil
	return nil
}

func (m *Manager) refreshLinkedPeerTransit(ctx context.Context, metadata instancestore.Record) error {
	if metadata.LinkedPeer == nil || metadata.Network == nil {
		return nil
	}
	peer, err := instancestore.Read(m.paths, metadata.LinkedPeer.InstanceID)
	if err != nil {
		return fmt.Errorf("read linked peer %s: %w", metadata.LinkedPeer.InstanceID, err)
	}
	if peer.LinkedPeer == nil || peer.LinkedPeer.InstanceID != metadata.ID {
		return errors.New("linked peer metadata is not reciprocal")
	}
	if peer.LinkedPeer.TransitAddress == metadata.Network.TransitInstance {
		return nil
	}
	peer.LinkedPeer.TransitAddress = metadata.Network.TransitInstance
	if instanceHasNetwork(peer) {
		policy, err := instanceEgressPolicy(peer)
		if err != nil {
			return err
		}
		if err := m.networks.ApplyEgressPolicy(ctx, instancePolicyBinding(peer, policy)); err != nil {
			return fmt.Errorf("allow the re-addressed linked peer: %w", err)
		}
	}
	if err := m.writeInstance(peer); err != nil {
		return fmt.Errorf("persist the re-addressed linked peer: %w", err)
	}
	if peer.State == microvm.StateStarted && m.launcher.VM(vmSpec(peer)).Running(ctx) {
		return m.applyGuestHosts(ctx, peer)
	}
	return nil
}

func ensureInstanceNotLinked(metadata instancestore.Record, operation string) error {
	if metadata.LinkedPeer == nil {
		return nil
	}
	return fmt.Errorf("cannot %s instance while it is linked to %s", operation, metadata.LinkedPeer.InstanceID)
}

func (m *Manager) applyGuestHosts(ctx context.Context, metadata instancestore.Record) error {
	if metadata.State != microvm.StateStarted || !m.launcher.VM(vmSpec(metadata)).Running(ctx) {
		return errors.New("linked guest is not running")
	}
	client, err := guestcontrol.NewClient(metadata.VsockSocket, metadata.ControlAuthToken)
	if err != nil {
		return err
	}
	defer client.Close()
	var entries []guestcontrol.HostsEntry
	if metadata.LinkedPeer != nil {
		entries = []guestcontrol.HostsEntry{{
			Address: metadata.LinkedPeer.TransitAddress,
			Aliases: append([]string(nil), metadata.LinkedPeer.Aliases...),
		}}
	}
	updateCtx, cancel := context.WithTimeout(ctx, linkedPeerUpdateTimeout)
	defer cancel()
	return client.ApplyHosts(updateCtx, entries)
}

func networkAliases(name, instanceID string) []string {
	compactID := strings.ReplaceAll(instanceID, "-", "")
	if uuid.Validate(instanceID) != nil || len(compactID) < aliasIDLength {
		compactID = "unknown"
	}
	stable := "sandbox-" + compactID[:min(len(compactID), aliasIDLength)] + ".internal"
	slug := strings.ToLower(strings.TrimSpace(name))
	slug = nonDNSLabelCharacters.ReplaceAllString(slug, "-")
	slug = strings.Trim(slug, "-")
	if len(slug) > maxDNSLabelLength {
		slug = strings.TrimRight(slug[:maxDNSLabelLength], "-")
	}
	if slug == "" || slug == "localhost" {
		return []string{stable}
	}
	return []string{slug, slug + ".sandbox", stable}
}

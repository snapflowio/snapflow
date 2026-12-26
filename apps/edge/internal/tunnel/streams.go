// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package tunnel

import (
	"context"
	"errors"
	"net/netip"
	"slices"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/edge/internal/routes"
	"github.com/snapflowio/tunnel-go/protocol"
	"github.com/snapflowio/tunnel-go/transport"
)

func (registry *Registry) OpenStream(
	ctx context.Context,
	route routes.Base,
	routeProtocol protocol.Protocol,
	source netip.AddrPort,
) (transport.Stream, error) {
	for range maxSessionsPerBinding - 1 {
		stream, err := registry.openStreamOnce(ctx, route, routeProtocol, source)
		if !isMachineDraining(err) {
			return stream, err
		}
	}
	return registry.openStreamOnce(ctx, route, routeProtocol, source)
}

func (registry *Registry) openStreamOnce(
	ctx context.Context,
	route routes.Base,
	routeProtocol protocol.Protocol,
	source netip.AddrPort,
) (transport.Stream, error) {
	now := time.Now()
	session, err := registry.sessionFor(route, now)
	if err != nil {
		return nil, err
	}
	if status, rejected := registry.cachedRejection(route, session.binding, now); rejected {
		return nil, &transport.StreamOpenRejectedError{Status: status}
	}
	registry.holdBackendStream(route.BackendID)
	stream, err := session.transport.OpenStream(ctx, protocol.StreamOpen{
		Binding:              session.binding,
		BackendID:            route.BackendID,
		AssignmentGeneration: route.AssignmentGeneration,
		ConnectionID:         uuid.New(),
		Protocol:             routeProtocol,
		Source:               source,
	})
	if err != nil {
		registry.releaseBackendStream(route.BackendID)
		if isMachineDraining(err) {
			session.draining.Store(true)
		}
		registry.recordTargetRejection(route, session.binding, err, now)
		return nil, err
	}
	registry.clearNegativeTarget(route, session.binding)
	session.activeStreams.Add(1)
	return newTrackedStream(
		stream,
		&session.activeStreams,
		func() { registry.releaseBackendStream(route.BackendID) },
	), nil
}

func (registry *Registry) BackendLoad(route routes.Base) (int64, bool) {
	now := time.Now()
	if !route.AcceptsNew(now) || registry.draining.Load() {
		return 0, false
	}
	registry.mu.RLock()
	defer registry.mu.RUnlock()
	session := registry.sessionForLocked(route)
	if session == nil {
		return 0, false
	}
	if _, rejected := registry.cachedRejectionLocked(route, session.binding, now); rejected {
		return 0, false
	}
	return registry.backendStreams[route.BackendID], true
}

func (registry *Registry) RejectedTarget(route routes.Base) (protocol.StreamOpenStatus, bool) {
	registry.mu.RLock()
	defer registry.mu.RUnlock()
	session := registry.sessionForLocked(route)
	if session == nil {
		return "", false
	}
	return registry.cachedRejectionLocked(route, session.binding, time.Now())
}

func (registry *Registry) DrainedBackends() []uuid.UUID {
	draining := registry.routes.Load().DrainingStreamBackends()
	registry.mu.RLock()
	defer registry.mu.RUnlock()
	return slices.DeleteFunc(draining, func(backendID uuid.UUID) bool {
		return registry.backendStreams[backendID] > 0
	})
}

func (registry *Registry) holdBackendStream(backendID uuid.UUID) {
	registry.mu.Lock()
	defer registry.mu.Unlock()
	registry.backendStreams[backendID]++
}

func (registry *Registry) releaseBackendStream(backendID uuid.UUID) {
	registry.mu.Lock()
	active := registry.backendStreams[backendID] - 1
	if active > 0 {
		registry.backendStreams[backendID] = active
	} else {
		delete(registry.backendStreams, backendID)
	}
	registry.mu.Unlock()
	if active <= 0 && registry.routes.Load().IsDraining(backendID) {
		registry.signalStatusChange()
	}
}

func (registry *Registry) SendUDP(
	route routes.Base,
	flowID uint64,
	payload []byte,
) error {
	if !route.Serves(time.Now()) {
		return ErrMachineUnavailable
	}
	session, err := registry.connectedSession(route)
	if err != nil {
		return err
	}
	return session.transport.SendUDP(
		protocol.DatagramToMachine,
		route.BackendID,
		route.AssignmentGeneration,
		flowID,
		payload,
	)
}

func isMachineDraining(err error) bool {
	var rejected *transport.StreamOpenRejectedError
	return errors.As(err, &rejected) && rejected.Status == protocol.StreamOpenStatusMachineDraining
}

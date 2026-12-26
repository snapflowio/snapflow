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
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"sync"
	"sync/atomic"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/network/tunnel/plan"
	"github.com/snapflowio/tunnel-go/protocol"
	"github.com/snapflowio/tunnel-go/transport"
)

const (
	tunnelsPerSlot               = 2
	acknowledgementRetryInterval = control.LongPollWait
	tunnelPlanExpiryCheck        = time.Second
	maximumMachineTunnelStreams  = 100_000
	receiveMachineByteLimit      = 256 << 20
)

type RuntimeTargetDialer interface {
	DialPort(context.Context, string, microvm.PortTarget) (net.Conn, error)
	GuestServiceTarget(context.Context, string, string) (microvm.ProxyTarget, error)
}

type LiveLogServer interface {
	LiveTailHandler(string) (http.Handler, error)
}

type SSHGatewayDialer interface {
	DialSSHGateway(context.Context, string) (net.Conn, error)
}

type ManagerConfig struct {
	Session   control.SessionCredentials
	MachineID uuid.UUID
}

type SessionValidity interface {
	ExpiresAt() time.Time
}

type ManagerDependencies struct {
	Runtime      RuntimeTargetDialer
	Logs         LiveLogServer
	SSHGateway   SSHGatewayDialer
	Client       *control.Client
	DesiredState *control.DesiredState
	Session      SessionValidity
}

type tunnelSlot struct {
	active      *edgeTunnel
	replacement *edgeTunnel
}

type Manager struct {
	log                    *slog.Logger
	runtime                RuntimeTargetDialer
	logs                   LiveLogServer
	sshGateway             SSHGatewayDialer
	client                 *control.Client
	desired                *control.DesiredState
	session                SessionValidity
	credentials            control.SessionCredentials
	machineID              uuid.UUID
	issuer                 *certificateIssuer
	streams                *streamAdmission
	receiveBudget          *transport.ReceiveBudget
	current                atomic.Pointer[plan.Plan]
	planMu                 sync.Mutex
	retainingExpiredPlan   bool
	acknowledgementPending bool
	mu                     sync.Mutex
	tunnels                map[uuid.UUID]*tunnelSlot
	prepared               bool
}

func NewManager(cfg ManagerConfig, deps ManagerDependencies) (*Manager, error) {
	if cfg.MachineID == uuid.Nil {
		return nil, errors.New("machine tunnel identity is required")
	}
	if err := cfg.Session.Validate(); err != nil {
		return nil, err
	}
	if deps.Session == nil {
		return nil, errors.New("machine session validity is required")
	}
	receiveBudget, err := transport.NewReceiveBudget(receiveMachineByteLimit)
	if err != nil {
		return nil, fmt.Errorf("initialize machine tunnel receive budget: %w", err)
	}
	issuer := &certificateIssuer{client: deps.Client, generation: cfg.Session.Generation, machineID: cfg.MachineID}
	return &Manager{
		log:         slog.Default().With(slog.String("component", "machine_tunnels")),
		runtime:     deps.Runtime,
		logs:        deps.Logs,
		sshGateway:  deps.SSHGateway,
		client:      deps.Client,
		desired:     deps.DesiredState,
		session:     deps.Session,
		credentials: cfg.Session, machineID: cfg.MachineID,
		issuer: issuer, streams: &streamAdmission{slots: make(chan struct{}, maximumMachineTunnelStreams)},
		tunnels:       make(map[uuid.UUID]*tunnelSlot),
		receiveBudget: receiveBudget,
	}, nil
}

func (manager *Manager) Prepare(
	preparationContext context.Context,
	lifecycleContext context.Context,
) error {
	manager.mu.Lock()
	if manager.prepared {
		manager.mu.Unlock()
		return errors.New("machine tunnel manager is already prepared")
	}
	manager.mu.Unlock()

	if err := manager.acceptFirstPlan(preparationContext, lifecycleContext); err != nil {
		manager.closeTunnels()
		return fmt.Errorf("prepare machine tunnel plan: %w", err)
	}
	tunnelPlan := manager.current.Load()
	if !manager.serves(tunnelPlan, time.Now()) {
		manager.closeTunnels()
		return errors.New("control plane returned no valid machine tunnel plan")
	}
	manager.mu.Lock()
	manager.prepared = true
	manager.mu.Unlock()
	return nil
}

func (manager *Manager) Run(ctx context.Context) error {
	manager.mu.Lock()
	prepared := manager.prepared
	manager.mu.Unlock()
	if !prepared {
		return errors.New("machine tunnel manager is not prepared")
	}
	expiryTicker := time.NewTicker(tunnelPlanExpiryCheck)
	defer expiryTicker.Stop()
	acknowledgementTicker := time.NewTicker(acknowledgementRetryInterval)
	defer acknowledgementTicker.Stop()
	defer manager.closeTunnels()
	for {
		select {
		case <-ctx.Done():
			return nil
		case <-manager.desired.TunnelPlan.Changed():
			manager.follow(ctx)
		case <-acknowledgementTicker.C:
			manager.retryAcknowledgement(ctx)
		case now := <-expiryTicker.C:
			manager.expirePlan(now)
		}
	}
}

func (manager *Manager) Close() {
	manager.closeTunnels()
}

func (manager *Manager) reconcile(ctx context.Context, tunnelPlan plan.Plan) {
	manager.mu.Lock()
	closing := make([]*edgeTunnel, 0)
	for edgeID, slot := range manager.tunnels {
		desired, exists := bindingForEdge(tunnelPlan, edgeID)
		if !exists {
			delete(manager.tunnels, edgeID)
			closing = appendTunnel(closing, slot.active, slot.replacement)
			manager.log.Info("Closing machine tunnel because its Edge left the tunnel plan", "edge_id", edgeID, "version", tunnelPlan.Version)
			continue
		}
		closing = appendTunnel(closing, manager.reconcileSlot(ctx, slot, desired))
	}
	for _, binding := range tunnelPlan.Bindings {
		if _, exists := manager.tunnels[binding.EdgeID]; exists {
			continue
		}
		replacement := manager.startTunnel(ctx, binding)
		manager.tunnels[binding.EdgeID] = &tunnelSlot{replacement: replacement}
	}
	manager.mu.Unlock()
	for _, tunnel := range closing {
		tunnel.close()
	}
}

func (manager *Manager) reconcileSlot(ctx context.Context, slot *tunnelSlot, desired plan.Binding) (stale *edgeTunnel) {
	if slot.replacement != nil && slot.replacement.binding.SameConnection(desired) {
		return nil
	}
	stale, slot.replacement = slot.replacement, nil
	if slot.active == nil || !slot.active.binding.SameConnection(desired) {
		slot.replacement = manager.startTunnel(ctx, desired)
	}
	return stale
}

func (manager *Manager) startTunnel(ctx context.Context, binding plan.Binding) *edgeTunnel {
	tunnel := newEdgeTunnel(ctx, manager, binding)
	go manager.promoteWhenReady(ctx, tunnel)
	return tunnel
}

func (manager *Manager) promoteWhenReady(ctx context.Context, replacement *edgeTunnel) {
	if !replacement.waitReady(ctx) {
		return
	}
	manager.mu.Lock()
	slot := manager.tunnels[replacement.binding.EdgeID]
	if slot == nil || slot.replacement != replacement {
		manager.mu.Unlock()
		replacement.close()
		return
	}
	previous := slot.active
	slot.active = replacement
	slot.replacement = nil
	manager.mu.Unlock()
	if previous != nil {
		manager.log.Info(
			"Closing machine tunnel because its binding was replaced",
			"edge_id", previous.binding.EdgeID,
			"binding_id", previous.binding.Identity.ID,
			"binding_revision", previous.binding.Identity.Revision,
		)
		previous.close()
	}
	manager.log.Info(
		"Machine tunnel ready",
		"edge_id", replacement.binding.EdgeID,
		"binding_id", replacement.binding.Identity.ID,
	)
}

func (manager *Manager) closeTunnels() {
	manager.mu.Lock()
	closing := make([]*edgeTunnel, 0, len(manager.tunnels)*tunnelsPerSlot)
	for edgeID, slot := range manager.tunnels {
		delete(manager.tunnels, edgeID)
		closing = appendTunnel(closing, slot.active, slot.replacement)
	}
	manager.mu.Unlock()
	for _, tunnel := range closing {
		tunnel.close()
	}
}

func (manager *Manager) target(
	binding protocol.Binding,
	backendID uuid.UUID,
	generation uint32,
) (plan.Target, bool) {
	now := time.Now()
	tunnelPlan := manager.current.Load()
	if !manager.serves(tunnelPlan, now) {
		return plan.Target{}, false
	}
	return tunnelPlan.TargetFor(binding, backendID, generation, now)
}

func (manager *Manager) serves(tunnelPlan *plan.Plan, now time.Time) bool {
	return tunnelPlan != nil && (tunnelPlan.ValidAt(now) || now.Before(manager.session.ExpiresAt()))
}

func bindingForEdge(tunnelPlan plan.Plan, edgeID uuid.UUID) (plan.Binding, bool) {
	for _, binding := range tunnelPlan.Bindings {
		if binding.EdgeID == edgeID {
			return binding, true
		}
	}
	return plan.Binding{}, false
}

func appendTunnel(destination []*edgeTunnel, tunnels ...*edgeTunnel) []*edgeTunnel {
	for _, tunnel := range tunnels {
		if tunnel != nil {
			destination = append(destination, tunnel)
		}
	}
	return destination
}

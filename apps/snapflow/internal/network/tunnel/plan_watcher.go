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
	"time"

	"github.com/snapflowio/snapflow/internal/network/tunnel/plan"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
	"github.com/snapflowio/tunnel-go/reconnect"
)

func (manager *Manager) acceptFirstPlan(
	preparationContext context.Context,
	lifecycleContext context.Context,
) error {
	failures := reconnect.DefaultBackoff()
	for {
		err := manager.desired.Refresh(preparationContext)
		if err == nil {
			document, changed := manager.desired.TunnelPlan.Next()
			if !changed {
				continue
			}
			if err = manager.apply(preparationContext, lifecycleContext, document); err == nil {
				return nil
			}
		}
		if permanentControlError(err) {
			return err
		}
		manager.log.WarnContext(preparationContext, "Machine tunnel plan was not accepted during startup; retrying", "error", err)
		if !reconnect.Wait(preparationContext, failures.Next()) {
			return errors.Join(err, preparationContext.Err())
		}
	}
}

func (manager *Manager) follow(ctx context.Context) {
	if err := manager.apply(ctx, ctx, manager.desired.TunnelPlan.Latest()); err != nil {
		manager.log.WarnContext(ctx, "Machine tunnel plan was not accepted; retained last-known-good plan", "error", err)
	}
}

func (manager *Manager) apply(
	requestContext context.Context,
	tunnelContext context.Context,
	document *apiclient.MachineTunnelPlanDto,
) error {
	tunnelPlan, err := plan.Parse(document, manager.machineID, manager.credentials.Generation, time.Now())
	if err != nil {
		return fmt.Errorf("validate machine tunnel plan: %w", err)
	}
	if err := manager.install(tunnelContext, tunnelPlan); err != nil {
		return err
	}
	if err := manager.acknowledge(requestContext, tunnelPlan); err != nil {
		return err
	}
	manager.log.DebugContext(requestContext, "Installed machine tunnel plan", "version", tunnelPlan.Version)
	return nil
}

func (manager *Manager) retryAcknowledgement(ctx context.Context) {
	current := manager.current.Load()
	if current == nil || !manager.acknowledgementPending {
		return
	}
	if err := manager.acknowledge(ctx, *current); err != nil {
		manager.log.WarnContext(ctx, "Machine tunnel plan acknowledgement failed; retrying", "error", err)
	}
}

func (manager *Manager) acknowledge(ctx context.Context, tunnelPlan plan.Plan) error {
	err := manager.acknowledgeTargetPlans(ctx, tunnelPlan)
	manager.acknowledgementPending = err != nil
	return err
}

func (manager *Manager) acknowledgeTargetPlans(ctx context.Context, tunnelPlan plan.Plan) error {
	var failures []error
	for _, binding := range tunnelPlan.Bindings {
		err := acknowledgeTargetPlan(ctx, manager.client, binding)
		if err == nil {
			continue
		}
		if fencedControlError(err) {
			manager.log.DebugContext(ctx, "Machine target plan was superseded before acknowledgement", "edge_id", binding.EdgeID, "error", err)
			continue
		}
		failures = append(failures, fmt.Errorf("acknowledge target plan for Edge %s: %w", binding.EdgeID, err))
	}
	return errors.Join(failures...)
}

func (manager *Manager) install(ctx context.Context, tunnelPlan plan.Plan) error {
	manager.planMu.Lock()
	defer manager.planMu.Unlock()
	if current := manager.current.Load(); current != nil {
		if tunnelPlan.Version < current.Version {
			return fmt.Errorf("machine tunnel plan version %d would roll back version %d", tunnelPlan.Version, current.Version)
		}
		if tunnelPlan.Version == current.Version && tunnelPlan.Digest != current.Digest {
			return fmt.Errorf("machine tunnel plan version %d changed content", tunnelPlan.Version)
		}
		if tunnelPlan.Version == current.Version {
			return nil
		}
	}
	manager.current.Store(&tunnelPlan)
	manager.retainingExpiredPlan = false
	manager.reconcile(ctx, tunnelPlan)
	return nil
}

func (manager *Manager) expirePlan(now time.Time) {
	manager.planMu.Lock()
	defer manager.planMu.Unlock()
	current := manager.current.Load()
	if current == nil || current.ValidAt(now) {
		return
	}
	sessionExpiresAt := manager.session.ExpiresAt()
	if manager.serves(current, now) {
		if !manager.retainingExpiredPlan {
			manager.retainingExpiredPlan = true
			manager.log.Info(
				"Machine tunnel plan was not refreshed before it expired; serving it while the machine session is valid",
				"version", current.Version,
				"session_expires_at", sessionExpiresAt,
			)
		}
		return
	}
	if manager.current.CompareAndSwap(current, nil) {
		manager.log.Warn(
			"Machine tunnel plan and machine session expired; closing all tunnels",
			"version", current.Version,
			"session_expires_at", sessionExpiresAt,
		)
		manager.closeTunnels()
	}
}

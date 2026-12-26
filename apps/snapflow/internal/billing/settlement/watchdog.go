// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"fmt"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const holdCheckInterval = 5 * time.Second

type holdCause struct {
	reason apiclient.MachinePaymentHoldReason
	detail string
}

type holdDecision struct {
	workloadID string
	cause      holdCause
}

type holdInputs struct {
	orders        []apiclient.MachineSettlementOrder
	machine       *holdCause
	running       map[string]bool
	fundingWindow time.Duration
	now           time.Time
}

type watchdog struct {
	runningSince map[string]time.Time
	held         map[string]bool
}

func newWatchdog() *watchdog {
	return &watchdog{runningSince: make(map[string]time.Time), held: make(map[string]bool)}
}

func (dog *watchdog) decide(inputs holdInputs) (hold []holdDecision, release []string) {
	dog.trackRunning(inputs.running, inputs.now)
	metered := meteredOrders(inputs.orders)
	for workloadID, order := range metered {
		held := dog.held[workloadID]
		cause := inputs.machine
		if cause == nil {
			cause = dog.fundingCause(workloadID, order, held, inputs.fundingWindow, inputs.now)
		}
		switch {
		case held && cause == nil:
			release = append(release, workloadID)
		case !held && cause != nil && (inputs.machine != nil || inputs.running[workloadID]):
			hold = append(hold, holdDecision{workloadID: workloadID, cause: *cause})
		}
	}
	for workloadID := range dog.held {
		if _, listed := metered[workloadID]; !listed {
			release = append(release, workloadID)
		}
	}
	return hold, release
}

func meteredOrders(orders []apiclient.MachineSettlementOrder) map[string]apiclient.MachineSettlementOrder {
	metered := make(map[string]apiclient.MachineSettlementOrder, len(orders))
	for _, order := range orders {
		if order.EndedAt == nil {
			metered[order.WorkloadId] = order
		}
	}
	return metered
}

func (dog *watchdog) trackRunning(running map[string]bool, now time.Time) {
	for workloadID := range running {
		if _, seen := dog.runningSince[workloadID]; !seen {
			dog.runningSince[workloadID] = now
		}
	}
	for workloadID := range dog.runningSince {
		if !running[workloadID] {
			delete(dog.runningSince, workloadID)
		}
	}
}

func (dog *watchdog) fundingCause(
	workloadID string,
	order apiclient.MachineSettlementOrder,
	held bool,
	window time.Duration,
	now time.Time,
) *holdCause {
	baseline := order.FundedThrough
	if since := dog.runningSince[workloadID]; !held && since.After(baseline) {
		baseline = since
	}
	if now.Sub(baseline) <= window {
		return nil
	}
	return &holdCause{
		reason: apiclient.MachinePaymentHoldReasonFundingLapsed,
		detail: fmt.Sprintf("the customer's funding fell more than %s behind", window),
	}
}

func (service *Service) machineCause(current *acceptedDocument, now time.Time) *holdCause {
	if age := now.Sub(current.receivedAt); age > current.staleAfter {
		return &holdCause{
			reason: apiclient.MachinePaymentHoldReasonEarningsUnreadable,
			detail: fmt.Sprintf("no settlement document arrived for %s", age.Truncate(time.Second)),
		}
	}
	if drift := service.currentChainDrift(); drift != nil {
		return &holdCause{reason: apiclient.MachinePaymentHoldReasonEarningsUnreadable, detail: drift.Error()}
	}
	return unpostedExcess(current.earnings.accruedUnposted, service.maxUnposted)
}

func (service *Service) enforce(ctx context.Context) {
	current := service.currentDocument()
	if current == nil {
		return
	}
	running, err := service.runningWorkloads(ctx)
	if err != nil {
		if ctx.Err() == nil {
			service.log.WarnContext(ctx, "Failed to inspect runtime inventory for payment holds", "error", err)
		}
		return
	}
	now := time.Now()
	hold, release := service.watchdog.decide(holdInputs{
		orders: current.document.Orders, machine: service.machineCause(current, now), running: running,
		fundingWindow: current.fundingWindow, now: now,
	})
	for _, decision := range hold {
		paused := state.PaymentHold{HeldAt: now, Reason: string(decision.cause.reason), Detail: decision.cause.detail}
		if service.apply(ctx, decision.workloadID, paused) {
			service.log.WarnContext(ctx, "Pausing a workload until Snapflow can pay for it",
				"workload_id", decision.workloadID, "reason", decision.cause.reason, "detail", decision.cause.detail)
		}
	}
	for _, workloadID := range release {
		if service.apply(ctx, workloadID, state.PaymentHold{}) {
			service.log.InfoContext(ctx, "Released a workload paused for payment", "workload_id", workloadID)
		}
	}
}

func (service *Service) runningWorkloads(ctx context.Context) (map[string]bool, error) {
	inventory, err := service.runtime.Inventory(ctx)
	if err != nil {
		return nil, err
	}
	running := make(map[string]bool, len(inventory))
	for index := range inventory {
		if inventory[index].ControlPlaneManaged && inventory[index].Info.State == microvm.StateStarted {
			running[inventory[index].ID] = true
		}
	}
	return running, nil
}

func (service *Service) apply(ctx context.Context, workloadID string, hold state.PaymentHold) bool {
	held := !hold.HeldAt.IsZero()
	if err := service.store.SetPaymentHold(ctx, workloadID, hold); err != nil {
		service.log.WarnContext(ctx, "Failed to store a payment hold", "workload_id", workloadID, "held", held, "error", err)
		return false
	}
	if held {
		service.watchdog.held[workloadID] = true
	} else {
		delete(service.watchdog.held, workloadID)
	}
	service.holds.Set(workloadID, held)
	return true
}

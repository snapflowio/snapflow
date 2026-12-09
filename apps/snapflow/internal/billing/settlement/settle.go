// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"context"
	"errors"
	"fmt"
	"math/big"
	"time"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/core/types"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	settleInterval      = time.Minute
	settleRetryInterval = 5 * time.Minute
)

type settleState struct {
	nextAt             time.Time
	signerLimitReadyAt time.Time
	claimLimitReadyAt  time.Time
	registerAt         time.Time
	selfSettleAt       time.Time
	credited           *big.Int
	markupBps          uint16
	document           *apiclient.MachineSettlementDocument
	alarmed            common.Address
	selfSettlement     *types.Transaction
}

func (service *Service) settleWhenDue(ctx context.Context) {
	now := time.Now()
	if now.Before(service.settling.nextAt) {
		return
	}
	service.settling.nextAt = now.Add(settleInterval)
	service.maintainPayout(ctx)
	service.settleDue(ctx, now)
	service.selfSettleWhenDue(ctx)
}

func (service *Service) settleDue(ctx context.Context, now time.Time) {
	escrow, candidates := service.loadCandidates(ctx)
	if escrow == nil {
		return
	}
	everything := service.drainReason(ctx)
	plan, due := service.plan(ctx, candidates, everything)
	if !due {
		return
	}
	err := service.settleThroughAPI(ctx, everything)
	if err == nil {
		return
	}
	if !errors.Is(err, errUneconomic) && !claimsWaitForNextEpoch(err) {
		service.settling.nextAt = now.Add(settleRetryInterval)
	}
	service.reportSettleFailure(ctx, plan, err)
}

func (service *Service) reportSettleFailure(ctx context.Context, plan settlePlan, err error) {
	switch {
	case errors.Is(err, errUneconomic) && plan.urgent:
		service.log.InfoContext(ctx, "Carrying the earnings over; Snapflow claims the vouchers near their deadline into this host's escrow balance",
			"reason", plan.reason, "detail", err)
	case errors.Is(err, errUneconomic):
		service.log.DebugContext(ctx, "Carrying the earnings over to a later payout", "reason", plan.reason, "detail", err)
	case errors.Is(err, errClaimLimitReached):
		service.log.InfoContext(ctx, "The escrow's hourly claim limit is used up; settling again in the next hour",
			"reason", plan.reason, "ready_at", service.settling.claimLimitReadyAt, "detail", err)
	case errors.Is(err, errClaimsUnpaid):
		service.log.InfoContext(ctx, "The escrow would pay nothing for these claims now; claiming again in the next hour",
			"reason", plan.reason, "ready_at", service.settling.claimLimitReadyAt, "detail", err)
	case errors.Is(err, errPayoutNotPinned):
		service.log.InfoContext(ctx, "Waiting for the pinned payout wallet to take effect on-chain before settling",
			"reason", plan.reason, "detail", err)
	case errors.Is(err, errPayoutUnapproved), errors.Is(err, errPayoutOffered):
		service.log.ErrorContext(ctx, "Refused to sign a withdrawal while the payout is not the approved wallet; earnings stay in escrow",
			"reason", plan.reason, "error", err)
	case plan.urgent:
		service.log.ErrorContext(ctx, "Failed to hand vouchers near their claim deadline to Snapflow's relayer; this machine settles them on-chain itself if they stay unclaimed",
			"reason", plan.reason, "error", err)
	default:
		service.log.WarnContext(ctx, "Failed to settle through Snapflow's relayer; retrying later", "reason", plan.reason, "error", err)
	}
}

func (service *Service) reportUnsettledOnRemoval(ctx context.Context) {
	_, channels, err := service.store.LoadSettlement(ctx)
	if err != nil {
		service.log.WarnContext(ctx, "Failed to load settlement channels", "error", err)
		return
	}
	unsettled, err := UnclaimedChannels(channels)
	if err != nil {
		service.log.WarnContext(ctx, "Some payment channels cannot be settled", "error", err)
	}
	if unsettled == 0 {
		return
	}
	service.log.WarnContext(ctx, "This machine was removed with unsettled vouchers; run `sudo snapflow payout export` to claim them from any wallet",
		"channels", unsettled)
}

func (service *Service) settleThroughAPI(ctx context.Context, everything settleReason) error {
	desired, err := service.desired.Read(ctx)
	if err != nil {
		return fmt.Errorf("read the settlement document: %w", err)
	}
	document := desired.Settlement
	if document == nil {
		return errors.New("read the settlement document: the desired state carries none")
	}
	if err := service.merge(ctx, document); err != nil {
		return err
	}
	if latest := document.LatestSettlement; latest != nil && inFlight(latest.Status) {
		service.log.DebugContext(ctx, "A settlement is still in flight", "settlement_id", latest.Id, "status", latest.Status)
		return nil
	}
	_, candidates := service.loadCandidates(ctx)
	plan, due := service.plan(ctx, candidates, everything)
	if !due {
		return nil
	}
	if err := service.approvedPayout(ctx, document); err != nil {
		return err
	}
	return service.submitSettlement(ctx, document, plan)
}

func (service *Service) submitSettlement(
	ctx context.Context,
	document *apiclient.MachineSettlementDocument,
	plan settlePlan,
) error {
	domain, err := decodeDomain(document.Domain)
	if err != nil {
		return err
	}
	minimum, err := decodeAmount("payout minimum", document.PayoutMinimumMicroUsd)
	if err != nil {
		return err
	}
	request, err := relayRequest(document, domain, service.host, plan, minimum)
	if err != nil {
		return fmt.Errorf("prepare the settlement: %w", err)
	}
	settlement, err := settleChannels(ctx, service.client, request)
	if claimsWaitForNextEpoch(err) {
		service.settling.claimLimitReadyAt = nextClaimEpoch(service.chainNow())
	}
	if err != nil {
		return err
	}
	if plan.reason == reasonSignerLimit {
		service.settling.signerLimitReadyAt = service.chainNow().Add(signerLimitCooldown)
	}
	service.log.InfoContext(ctx, "Handed a settlement to Snapflow's relayer", "settlement_id", settlement.Id,
		"reason", plan.reason, "channels", len(request.ChannelIds), "relay_fee", request.RelayFee, "payout", settlement.PayoutAddress)
	return nil
}

func claimsWaitForNextEpoch(err error) bool {
	return errors.Is(err, errClaimLimitReached) || errors.Is(err, errClaimsUnpaid)
}

func inFlight(status apiclient.HostSettlementStatus) bool {
	return status == apiclient.HostSettlementStatusQueued || status == apiclient.HostSettlementStatusSent
}

func (service *Service) observeClaimLimit(latest *apiclient.HostSettlement) {
	if latest == nil || latest.Status != apiclient.HostSettlementStatusPartial || latest.SettledAt == nil {
		return
	}
	if readyAt := nextClaimEpoch(*latest.SettledAt); readyAt.After(service.settling.claimLimitReadyAt) {
		service.settling.claimLimitReadyAt = readyAt
	}
}

func (service *Service) loadCandidates(ctx context.Context) (*state.SettlementEscrow, []claimable) {
	if service.settling.document == nil {
		return nil, nil
	}
	escrow, channels, err := service.store.LoadSettlement(ctx)
	if err != nil {
		if ctx.Err() == nil {
			service.log.WarnContext(ctx, "Failed to load settlement channels", "error", err)
		}
		return nil, nil
	}
	if escrow == nil {
		return nil, nil
	}
	candidates, err := claimableChannels(listedChannels(channels), service.settling.markupBps)
	if err != nil {
		service.log.WarnContext(ctx, "Some payment channels cannot be settled", "error", err)
	}
	return escrow, candidates
}

func (service *Service) plan(ctx context.Context, candidates []claimable, everything settleReason) (settlePlan, bool) {
	document := service.settling.document
	minimum, err := decodeAmount("payout minimum", document.PayoutMinimumMicroUsd)
	if err != nil {
		service.log.WarnContext(ctx, "Cannot plan a settlement: the payout minimum is invalid", "error", err)
		return settlePlan{}, false
	}
	terms := settleTerms{
		payoutMinimum: minimum, credited: new(big.Int).Set(service.settling.credited), maxFloat: service.maxFloat,
		signerLimitReadyAt: service.settling.signerLimitReadyAt, claimLimitReadyAt: service.settling.claimLimitReadyAt,
		everything: everything,
	}
	if deadline := document.ClaimDeadline; deadline != nil {
		terms.claimDeadline = *deadline
	}
	return planSettlement(candidates, terms, service.chainNow())
}

func (service *Service) drainReason(ctx context.Context) settleReason {
	draining, err := machineDraining(ctx, service.client)
	if err != nil {
		service.log.WarnContext(ctx, "Failed to check whether the machine is draining", "error", err)
		return ""
	}
	if draining {
		return reasonDraining
	}
	return ""
}

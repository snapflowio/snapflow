// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"math/big"
	"slices"
	"time"

	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	signerLimitCooldown = time.Hour
	claimDeadlineNotice = escrowhash.RelayerSettleWindow + escrowhash.HostExitWindow
)

type settleReason string

const (
	reasonPayoutMinimum settleReason = "the pending earnings reached the payout minimum"
	reasonFloatExceeded settleReason = "a channel exceeds the maximum unclaimed float"
	reasonSignerLimit   settleReason = "a customer's signer reached its hourly cap or its total budget"
	reasonClaimDeadline settleReason = "unclaimed vouchers near their claim deadline"
	reasonDraining      settleReason = "the machine is draining"
)

type claimable struct {
	acceptedClaim
	earned        *big.Int
	signerLimited bool
}

type settleTerms struct {
	payoutMinimum      *big.Int
	credited           *big.Int
	maxFloat           *big.Int
	claimDeadline      time.Time
	signerLimitReadyAt time.Time
	claimLimitReadyAt  time.Time
	everything         settleReason
}

type settlePlan struct {
	reason   settleReason
	urgent   bool
	forced   bool
	credited *big.Int
	channels []claimable
}

func (plan settlePlan) withdrawable() *big.Int {
	if plan.credited == nil {
		return new(big.Int)
	}
	return new(big.Int).Set(plan.credited)
}

func (plan settlePlan) earned() *big.Int {
	total := new(big.Int)
	for _, candidate := range plan.channels {
		total.Add(total, candidate.earned)
	}
	return total
}

func claimableChannels(channels []state.SettlementChannel, markupBps uint16) ([]claimable, error) {
	claims, err := acceptedClaims(channels)
	candidates := make([]claimable, 0, len(claims))
	for _, claim := range claims {
		candidates = append(candidates, claimable{
			acceptedClaim: claim,
			earned:        hostShare(claim.claimed, claim.voucher.voucher.CumulativeAmount, markupBps),
			signerLimited: signerLimited(claim.channel.Channel.VoucherLimit),
		})
	}
	return candidates, err
}

func signerLimited(limit *apiclient.VoucherLimit) bool {
	return limit != nil && (*limit == apiclient.VoucherLimitSignerCap || *limit == apiclient.VoucherLimitSignerBudget)
}

func planSettlement(candidates []claimable, terms settleTerms, now time.Time) (settlePlan, bool) {
	if now.Before(terms.claimLimitReadyAt) {
		candidates = nil
	}
	if len(candidates) == 0 && terms.credited.Sign() == 0 {
		return settlePlan{}, false
	}
	ordered := slices.Clone(candidates)
	slices.SortStableFunc(ordered, compareUrgency)
	plan := settlePlan{credited: terms.credited, channels: ordered[:min(len(ordered), escrowhash.MaxBatchSize)]}
	total := new(big.Int).Set(terms.credited)
	floatExceeded, limited := false, false
	for _, candidate := range ordered {
		total.Add(total, candidate.earned)
		floatExceeded = floatExceeded || candidate.unclaimed.Cmp(terms.maxFloat) > 0
		limited = limited || candidate.signerLimited
	}
	switch {
	case terms.everything != "":
		plan.reason, plan.urgent, plan.forced = terms.everything, true, true
	case terms.deadlineNear(now):
		plan.reason, plan.urgent = reasonClaimDeadline, true
	case floatExceeded:
		plan.reason = reasonFloatExceeded
	case limited && !now.Before(terms.signerLimitReadyAt):
		plan.reason, plan.forced = reasonSignerLimit, true
	case total.Cmp(terms.payoutMinimum) >= 0:
		plan.reason = reasonPayoutMinimum
	default:
		return settlePlan{}, false
	}
	return plan, true
}

func (terms settleTerms) deadlineNear(now time.Time) bool {
	return !terms.claimDeadline.IsZero() && !now.Before(terms.claimDeadline.Add(-claimDeadlineNotice))
}

func (plan settlePlan) economic(fee, payoutMinimum *big.Int) (*big.Int, bool) {
	net := new(big.Int).Sub(plan.withdrawable(), fee)
	if net.Sign() <= 0 {
		return net, false
	}
	return net, plan.forced || net.Cmp(payoutMinimum) >= 0
}

func (plan settlePlan) claimable(payoutMinimum *big.Int) bool {
	earned := plan.earned()
	return earned.Sign() > 0 && (plan.forced || earned.Cmp(payoutMinimum) >= 0)
}

func compareUrgency(left, right claimable) int {
	if left.signerLimited != right.signerLimited {
		if left.signerLimited {
			return -1
		}
		return 1
	}
	return right.earned.Cmp(left.earned)
}

func nextClaimEpoch(at time.Time) time.Time {
	return at.Truncate(escrowhash.ClaimLimitWindow).Add(escrowhash.ClaimLimitWindow)
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"cmp"
	"context"
	"maps"
	"slices"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

const (
	exitRankPending = iota
	exitRankPinned
	exitRankKept
)

type exitGroup struct {
	escrow state.EscrowDomain
	pinned bool
	claims []acceptedClaim
}

type lapseCheck struct {
	chain       *escrowChain
	unfrozen    uint64
	claimWindow uint64
	grants      map[common.Address]escrow.SignerGrant
}

func listedChannels(channels []state.SettlementChannel) []state.SettlementChannel {
	return slices.DeleteFunc(slices.Clone(channels), func(channel state.SettlementChannel) bool { return !channel.Listed() })
}

func exitGroups(pinned state.EscrowDomain, pending *state.EscrowDomain, claims []acceptedClaim) []exitGroup {
	byEscrow := make(map[state.EscrowDomain][]acceptedClaim)
	for _, claim := range claims {
		byEscrow[claim.channel.Escrow] = append(byEscrow[claim.channel.Escrow], claim)
	}
	rank := func(pin state.EscrowDomain) int {
		switch {
		case pending != nil && pin == *pending:
			return exitRankPending
		case pin == pinned:
			return exitRankPinned
		default:
			return exitRankKept
		}
	}
	pins := slices.SortedFunc(maps.Keys(byEscrow), func(left, right state.EscrowDomain) int {
		return cmp.Or(cmp.Compare(rank(left), rank(right)), cmp.Compare(left.ChainID, right.ChainID),
			left.VerifyingContract.Cmp(right.VerifyingContract))
	})
	groups := make([]exitGroup, 0, len(pins))
	for _, pin := range pins {
		groups = append(groups, exitGroup{escrow: pin, pinned: pin == pinned, claims: byEscrow[pin]})
	}
	return groups
}

func (service *Service) pendingExitEscrow() *state.EscrowDomain {
	transaction := service.settling.selfSettlement
	if transaction == nil || transaction.To() == nil {
		return nil
	}
	return &state.EscrowDomain{ChainID: transaction.ChainId().Int64(), VerifyingContract: *transaction.To()}
}

func (service *Service) forgetSettled(ctx context.Context, chain *escrowChain, claims []acceptedClaim) ([]acceptedClaim, error) {
	kept := make([]acceptedClaim, 0, len(claims))
	var (
		forgotten []string
		check     *lapseCheck
		err       error
	)
	for _, claim := range claims {
		if claim.channel.Listed() {
			kept = append(kept, claim)
			continue
		}
		if check == nil {
			if check, err = newLapseCheck(ctx, chain); err != nil {
				return nil, err
			}
		}
		settled, err := check.settled(ctx, claim)
		if err != nil {
			return nil, err
		}
		if settled {
			forgotten = append(forgotten, claim.channel.ID())
			continue
		}
		kept = append(kept, claim)
	}
	if err := service.store.ForgetUnlistedChannels(ctx, forgotten); err != nil {
		return nil, err
	}
	if len(forgotten) > 0 {
		service.log.InfoContext(ctx, "Forgot kept payment channels the escrow shows claimed or past their claim deadline",
			"chain_id", chain.domain.ChainID, "escrow", chain.domain.VerifyingContract.Hex(), "channels", forgotten)
	}
	return kept, nil
}

func newLapseCheck(ctx context.Context, chain *escrowChain) (*lapseCheck, error) {
	unfrozen, err := chain.unfrozenTime(ctx)
	if err != nil {
		return nil, err
	}
	claimWindow, err := chain.claimWindow(ctx)
	if err != nil {
		return nil, err
	}
	return &lapseCheck{
		chain: chain, unfrozen: unfrozen, claimWindow: claimWindow, grants: make(map[common.Address]escrow.SignerGrant),
	}, nil
}

func (check *lapseCheck) settled(ctx context.Context, claim acceptedClaim) (bool, error) {
	claimed, err := check.chain.claimedOf(ctx, claim.channelID)
	if err != nil {
		return false, err
	}
	if claimed.Cmp(claim.voucher.voucher.CumulativeAmount) >= 0 {
		return true, nil
	}
	grant, found := check.grants[claim.voucher.signer]
	if !found {
		if grant, err = check.chain.signerOf(ctx, claim.voucher.signer); err != nil {
			return false, err
		}
		check.grants[claim.voucher.signer] = grant
	}
	return signerLapsed(grant, claim.voucher.voucher, check.unfrozen, check.claimWindow), nil
}

func signerLapsed(grant escrow.SignerGrant, voucher escrow.Voucher, unfrozen, claimWindow uint64) bool {
	return grant.Customer != voucher.Customer || grant.Revoked || voucher.Timestamp >= grant.Expiry ||
		unfrozen >= grant.Expiry-grant.FreezeOffset+claimWindow || (grant.ThawEnd != 0 && unfrozen >= grant.ThawEnd)
}

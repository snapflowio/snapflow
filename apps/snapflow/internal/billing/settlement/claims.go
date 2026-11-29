// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"errors"
	"fmt"
	"math/big"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

type acceptedClaim struct {
	channel   state.SettlementChannel
	channelID common.Hash
	voucher   signedVoucher
	claimed   *big.Int
	unclaimed *big.Int
}

func acceptedClaims(channels []state.SettlementChannel) ([]acceptedClaim, error) {
	claims := []acceptedClaim{}
	var failures []error
	for _, channel := range channels {
		claim, found, err := acceptedClaimOf(channel)
		if err != nil {
			failures = append(failures, fmt.Errorf("payment channel %s: %w", channel.ID(), err))
			continue
		}
		if found {
			claims = append(claims, claim)
		}
	}
	return claims, errors.Join(failures...)
}

func acceptedClaimOf(channel state.SettlementChannel) (acceptedClaim, bool, error) {
	if channel.Channel.Voucher == nil {
		return acceptedClaim{}, false, nil
	}
	claimed, cumulative, err := channelAmounts(channel.Channel)
	if err != nil || cumulative.Cmp(claimed) <= 0 {
		return acceptedClaim{}, false, err
	}
	voucher, err := decodeSigned(*channel.Channel.Voucher)
	if err != nil {
		return acceptedClaim{}, false, err
	}
	channelID, err := decodeHash("channel id", channel.Channel.ChannelId)
	if err != nil {
		return acceptedClaim{}, false, err
	}
	return acceptedClaim{
		channel: channel, channelID: channelID, voucher: voucher,
		claimed: claimed, unclaimed: cumulative.Sub(cumulative, claimed),
	}, true, nil
}

func (claim acceptedClaim) item() escrow.ClaimItem {
	return escrow.ClaimItem{
		Voucher: claim.voucher.voucher, Signature: claim.voucher.signature, Signer: claim.voucher.signer,
		MaxAmount: claim.voucher.voucher.CumulativeAmount,
	}
}

func (claim acceptedClaim) delegated() bool {
	return claim.voucher.signer != claim.voucher.voucher.Customer
}

func claimItems[T interface{ item() escrow.ClaimItem }](claims []T) []escrow.ClaimItem {
	items := make([]escrow.ClaimItem, 0, len(claims))
	for _, claim := range claims {
		items = append(items, claim.item())
	}
	return items
}

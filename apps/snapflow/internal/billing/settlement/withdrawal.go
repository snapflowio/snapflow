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
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

var (
	errNoRelayFeeQuote = errors.New("the API has no relay fee quote while its chain is unreachable")
	errUneconomic      = errors.New("the payout after its relay fee is below the payout minimum; the earnings carry over")
)

func relayRequest(
	document *apiclient.MachineSettlementDocument,
	domain escrowhash.Domain,
	host *state.HostKey,
	plan settlePlan,
	payoutMinimum *big.Int,
) (apiclient.SettleMachineChannels, error) {
	relayer, terms, err := relayTerms(document)
	if err != nil {
		return apiclient.SettleMachineChannels{}, err
	}
	channels := plan.channels[:min(len(plan.channels), terms.batchSize)]
	fee := terms.fee(len(channels))
	batch := settlePlan{forced: plan.forced, credited: plan.credited, channels: channels}
	if net, ok := batch.economic(fee, payoutMinimum); !ok {
		if !batch.claimable(payoutMinimum) {
			return apiclient.SettleMachineChannels{}, fmt.Errorf("%w: available %s, relay fee %s, net %s, claims %s, minimum %s",
				errUneconomic, batch.withdrawable(), fee, net, batch.earned(), payoutMinimum)
		}
		fee = new(big.Int)
	}
	withdrawal := escrow.HostWithdrawal{
		Host: host.Address(), Relayer: relayer, RelayFee: fee, Nonce: terms.nonce, Deadline: terms.deadline,
	}
	signature, err := signHostWithdrawal(domain, host, withdrawal)
	if err != nil {
		return apiclient.SettleMachineChannels{}, err
	}
	channelIDs := make([]string, 0, len(channels))
	for _, candidate := range channels {
		channelIDs = append(channelIDs, candidate.channelID.Hex())
	}
	return apiclient.SettleMachineChannels{
		ChannelIds: channelIDs, RelayFee: fee.String(), Nonce: terms.nonce.String(), Deadline: terms.deadline.String(),
		Signature: hexutil.Encode(signature),
	}, nil
}

type relayQuote struct {
	batchSize int
	base      *big.Int
	perClaim  *big.Int
	maximum   *big.Int
	nonce     *big.Int
	deadline  *big.Int
}

func relayTerms(document *apiclient.MachineSettlementDocument) (common.Address, relayQuote, error) {
	relayer := document.Relayer
	address, err := decodeAddress("relayer", relayer.Address)
	if err != nil {
		return common.Address{}, relayQuote{}, err
	}
	if address == (common.Address{}) {
		return common.Address{}, relayQuote{}, errors.New("the document names no relayer")
	}
	quote := relayer.Quote
	if quote == nil {
		return common.Address{}, relayQuote{}, errNoRelayFeeQuote
	}
	terms := relayQuote{batchSize: min(relayer.MaxBatchSize, escrowhash.MaxBatchSize)}
	if terms.batchSize < 1 {
		return common.Address{}, relayQuote{}, fmt.Errorf("invalid relayer batch size %d", relayer.MaxBatchSize)
	}
	if terms.deadline, err = documentSignatureDeadline(document, quote.QuotedAt); err != nil {
		return common.Address{}, relayQuote{}, err
	}
	if terms.base, err = decodeAmount("base relay fee", quote.BaseMicroUsd); err != nil {
		return common.Address{}, relayQuote{}, err
	}
	if terms.perClaim, err = decodeAmount("per-claim relay fee", quote.PerClaimMicroUsd); err != nil {
		return common.Address{}, relayQuote{}, err
	}
	if terms.maximum, err = decodeAmount("maximum relay fee", quote.MaximumMicroUsd); err != nil {
		return common.Address{}, relayQuote{}, err
	}
	if terms.nonce, err = decodeUint("host withdrawal nonce", quote.HostWithdrawalNonce, uint256Bits); err != nil {
		return common.Address{}, relayQuote{}, err
	}
	return address, terms, nil
}

func (quote relayQuote) fee(claims int) *big.Int {
	fee := new(big.Int).Mul(quote.perClaim, big.NewInt(int64(claims)))
	fee.Add(fee, quote.base)
	ceiling := big.NewInt(escrowhash.MaxRelayFee)
	if quote.maximum.Cmp(ceiling) < 0 {
		ceiling = quote.maximum
	}
	if fee.Cmp(ceiling) > 0 {
		return new(big.Int).Set(ceiling)
	}
	return fee
}

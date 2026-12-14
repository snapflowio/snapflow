// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"fmt"
	"maps"
	"slices"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/snapflowio/contracts-go/escrow"
	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

const (
	exitClaimDescription    = "claimBatch: claim accepted vouchers into the host key's escrow balance, locked for the escrow's withdrawal delay"
	exitWithdrawDescription = "withdrawHost: pay the host key's earnings past the withdrawal delay to its pinned payout address; it reverts with NothingToWithdraw until some are"
)

type ExitCall struct {
	Description string `json:"description"`
	ChainID     int64  `json:"chainId"`
	To          string `json:"to"`
	Data        string `json:"data"`
}

type ExitCalls struct {
	Host  string     `json:"host"`
	Calls []ExitCall `json:"calls"`
}

func UnclaimedChannels(channels []state.SettlementChannel) (int, error) {
	claims, err := acceptedClaims(channels)
	return len(claims), err
}

func ExportExit(stored state.SettlementEscrow, channels []state.SettlementChannel, host common.Address) (ExitCalls, error) {
	domain, err := decodeDomain(stored.Domain)
	if err != nil {
		return ExitCalls{}, err
	}
	claims, err := acceptedClaims(channels)
	if err != nil {
		return ExitCalls{}, err
	}
	exit := ExitCalls{Host: host.Hex(), Calls: []ExitCall{}}
	groups := exitGroups(escrowPin(domain), nil, claims)
	if !slices.ContainsFunc(groups, func(group exitGroup) bool { return group.pinned }) {
		groups = append(groups, exitGroup{escrow: escrowPin(domain), pinned: true})
	}
	for _, group := range groups {
		if err := exit.add(group, host); err != nil {
			return ExitCalls{}, err
		}
	}
	return exit, nil
}

func (exit *ExitCalls) add(group exitGroup, host common.Address) error {
	contract := escrow.NewSnapflowEscrow()
	for batch := range slices.Chunk(group.claims, escrowhash.MaxBatchSize) {
		calldata, err := contract.TryPackClaimBatch(claimItems(batch))
		if err != nil {
			return fmt.Errorf("encode the claim batch: %w", err)
		}
		exit.Calls = append(exit.Calls, exitCall(group.escrow, exitClaimDescription, calldata))
	}
	withdrawn := map[common.Address]bool{}
	for _, claim := range group.claims {
		withdrawn[claim.voucher.voucher.Host] = true
	}
	withdrawn[host] = true
	for _, payee := range slices.SortedFunc(maps.Keys(withdrawn), common.Address.Cmp) {
		calldata, err := contract.TryPackWithdrawHost(payee)
		if err != nil {
			return fmt.Errorf("encode the host withdrawal: %w", err)
		}
		exit.Calls = append(exit.Calls, exitCall(group.escrow, exitWithdrawDescription, calldata))
	}
	return nil
}

func exitCall(pin state.EscrowDomain, description string, calldata []byte) ExitCall {
	return ExitCall{
		Description: description, ChainID: pin.ChainID, To: pin.VerifyingContract.Hex(), Data: hexutil.Encode(calldata),
	}
}

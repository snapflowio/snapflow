// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"fmt"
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
	To          string `json:"to"`
	Data        string `json:"data"`
}

type ExitCalls struct {
	ChainID int64      `json:"chainId"`
	Escrow  string     `json:"escrow"`
	Host    string     `json:"host"`
	Calls   []ExitCall `json:"calls"`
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
	contract := escrow.NewSnapflowEscrow()
	exit := ExitCalls{
		ChainID: domain.ChainID.Int64(), Escrow: domain.VerifyingContract.Hex(), Host: host.Hex(), Calls: []ExitCall{},
	}
	for batch := range slices.Chunk(claims, escrowhash.MaxBatchSize) {
		calldata, err := contract.TryPackClaimBatch(claimItems(batch))
		if err != nil {
			return ExitCalls{}, fmt.Errorf("encode the claim batch: %w", err)
		}
		exit.Calls = append(exit.Calls, exit.call(exitClaimDescription, calldata))
	}
	calldata, err := contract.TryPackWithdrawHost(host)
	if err != nil {
		return ExitCalls{}, fmt.Errorf("encode the host withdrawal: %w", err)
	}
	exit.Calls = append(exit.Calls, exit.call(exitWithdrawDescription, calldata))
	return exit, nil
}

func (exit ExitCalls) call(description string, calldata []byte) ExitCall {
	return ExitCall{Description: description, To: exit.Escrow, Data: hexutil.Encode(calldata)}
}

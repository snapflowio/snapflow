// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"errors"
	"fmt"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/snapflow/internal/billing/settlement"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

var errNoPayoutsContract = errors.New("this machine has not pinned a payouts contract yet, so there is nothing to export")

type PayoutAcceptResult struct {
	Pinned   string `json:"pinned"`
	Previous string `json:"previous,omitempty"`
}

type PayoutsContractResult struct {
	Pinned   state.PayoutsDomain  `json:"pinned"`
	Previous *state.PayoutsDomain `json:"previous,omitempty"`
}

func (result *StatusResult) inspectPayouts(ctx context.Context, cfg *config.Config) {
	if !result.Registration.Registered {
		return
	}
	stateDirectory := cfg.Machine.StateDirectory
	payoutAddress, err := state.InspectPayoutAddress(ctx, stateDirectory)
	if err != nil {
		result.fail(err)
		return
	}
	result.PayoutAddress = payoutAddress
	domains, err := state.InspectPayoutsDomain(ctx, stateDirectory)
	if err != nil {
		result.fail(err)
		return
	}
	result.PayoutsDomain = domains
	snapshot, err := state.InspectSettlementSnapshot(ctx, stateDirectory)
	if err != nil {
		result.fail(err)
		return
	}
	if snapshot != nil {
		result.Earnings = &snapshot.Document.Earnings
	}
}

func AcceptPayoutAddress(ctx context.Context, cfg *config.Config, address common.Address) (PayoutAcceptResult, error) {
	result := PayoutAcceptResult{Pinned: address.Hex()}
	err := state.PinPayoutAddress(ctx, cfg.Machine.StateDirectory, func(current *state.PayoutAddress) (*state.PayoutAddress, error) {
		if current != nil && current.Pinned != address {
			result.Previous = current.Pinned.Hex()
		}
		return &state.PayoutAddress{Pinned: address}, nil
	})
	if err != nil {
		return PayoutAcceptResult{}, fmt.Errorf("pin the payout wallet: %w", err)
	}
	return result, nil
}

func AcceptPayoutsContract(ctx context.Context, cfg *config.Config, domain state.PayoutsDomain) (PayoutsContractResult, error) {
	result := PayoutsContractResult{Pinned: domain}
	err := state.PinPayoutsDomain(ctx, cfg.Machine.StateDirectory, func(current *state.PayoutsDomainPin) (*state.PayoutsDomainPin, error) {
		if current != nil && current.Pinned != domain {
			previous := current.Pinned
			result.Previous = &previous
		}
		return &state.PayoutsDomainPin{Pinned: domain}, nil
	})
	if err != nil {
		return PayoutsContractResult{}, fmt.Errorf("pin the payouts contract: %w", err)
	}
	return result, nil
}

func ExportPayout(ctx context.Context, cfg *config.Config) (settlement.WithdrawCall, error) {
	inspection, err := state.Inspect(ctx, cfg.Machine.StateDirectory)
	if err != nil {
		return settlement.WithdrawCall{}, err
	}
	domains, err := state.InspectPayoutsDomain(ctx, cfg.Machine.StateDirectory)
	if err != nil {
		return settlement.WithdrawCall{}, err
	}
	if domains == nil {
		return settlement.WithdrawCall{}, errNoPayoutsContract
	}
	if !common.IsHexAddress(inspection.HostAddress) {
		return settlement.WithdrawCall{}, fmt.Errorf("the enrolled host key address %q is invalid", inspection.HostAddress)
	}
	return settlement.ExportWithdrawal(domains.Pinned, common.HexToAddress(inspection.HostAddress))
}

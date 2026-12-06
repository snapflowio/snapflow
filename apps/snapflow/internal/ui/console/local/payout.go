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

var errNoSettlement = errors.New("this machine has not received a settlement document yet, so it holds no vouchers to export")

type PayoutAcceptResult struct {
	Pinned   string `json:"pinned"`
	Previous string `json:"previous,omitempty"`
}

func (result *StatusResult) inspectPayoutAddress(ctx context.Context, cfg *config.Config) {
	if !result.Registration.Registered {
		return
	}
	payouts, err := state.InspectPayoutAddress(ctx, cfg.Machine.StateDirectory)
	if err != nil {
		result.fail(err)
		return
	}
	result.PayoutAddress = payouts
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

func ExportPayout(ctx context.Context, cfg *config.Config) (settlement.ExitCalls, error) {
	inspection, err := state.Inspect(ctx, cfg.Machine.StateDirectory)
	if err != nil {
		return settlement.ExitCalls{}, err
	}
	escrow, channels, err := state.InspectSettlement(ctx, cfg.Machine.StateDirectory)
	if err != nil {
		return settlement.ExitCalls{}, err
	}
	if escrow == nil {
		return settlement.ExitCalls{}, errNoSettlement
	}
	if !common.IsHexAddress(inspection.HostAddress) {
		return settlement.ExitCalls{}, fmt.Errorf("the enrolled host key address %q is invalid", inspection.HostAddress)
	}
	return settlement.ExportExit(*escrow, channels, common.HexToAddress(inspection.HostAddress))
}

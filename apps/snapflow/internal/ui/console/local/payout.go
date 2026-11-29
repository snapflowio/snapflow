// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"fmt"

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

type PayoutAcceptResult struct {
	Pinned   string `json:"pinned"`
	Previous string `json:"previous,omitempty"`
}

func (result *StatusResult) inspectPayoutAddress(cfg *config.Config) {
	if !result.Registration.Registered {
		return
	}
	payouts, err := state.LoadPayoutAddress(cfg.Machine.StateDirectory)
	if err != nil {
		result.fail(err)
		return
	}
	result.PayoutAddress = payouts
}

func AcceptPayoutAddress(cfg *config.Config, address common.Address) (PayoutAcceptResult, error) {
	current, err := state.LoadPayoutAddress(cfg.Machine.StateDirectory)
	if err != nil {
		return PayoutAcceptResult{}, err
	}
	if err := state.SavePayoutAddress(cfg.Machine.StateDirectory, state.PayoutAddress{Pinned: address}); err != nil {
		return PayoutAcceptResult{}, fmt.Errorf("pin the payout wallet: %w", err)
	}
	result := PayoutAcceptResult{Pinned: address.Hex()}
	if current != nil && current.Pinned != address {
		result.Previous = current.Pinned.Hex()
	}
	return result, nil
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"fmt"

	"github.com/ethereum/go-ethereum/common"
	"github.com/ethereum/go-ethereum/common/hexutil"
	"github.com/snapflowio/contracts-go/payouts"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

const withdrawHostDescription = "withdrawHost: pay the host key's unlocked earnings to its pinned payout address; " +
	"it reverts with NothingToWithdraw until some are unlocked"

type WithdrawCall struct {
	Description string `json:"description"`
	Host        string `json:"host"`
	ChainID     int64  `json:"chainId"`
	To          string `json:"to"`
	Data        string `json:"data"`
}

func ExportWithdrawal(domain state.PayoutsDomain, host common.Address) (WithdrawCall, error) {
	calldata, err := payouts.NewSnapflowSupplierPayouts().TryPackWithdrawHost(host)
	if err != nil {
		return WithdrawCall{}, fmt.Errorf("encode the host withdrawal: %w", err)
	}
	return WithdrawCall{
		Description: withdrawHostDescription, Host: host.Hex(), ChainID: domain.ChainID,
		To: domain.VerifyingContract.Hex(), Data: hexutil.Encode(calldata),
	}, nil
}

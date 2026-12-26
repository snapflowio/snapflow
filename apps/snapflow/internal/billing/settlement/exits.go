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

	"github.com/ethereum/go-ethereum/common"
	"github.com/snapflowio/snapflow/internal/foundation/state"
)

var ErrEarningsUnpinned = errors.New("this machine's host key is owed earnings, but no payout address is pinned on-chain to withdraw them to")

func RequireWithdrawable(snapshot *state.SettlementSnapshot) error {
	if snapshot == nil {
		return nil
	}
	amounts, err := decodeEarnings(snapshot.Document.Earnings)
	if err != nil {
		return fmt.Errorf("read the stored earnings: %w", err)
	}
	owed := amounts.owed()
	if owed.Sign() == 0 {
		return nil
	}
	pin, err := decodePayoutPin(snapshot.Document.Payout)
	if err != nil {
		return fmt.Errorf("read the stored payout pin: %w", err)
	}
	if pin.Current != (common.Address{}) {
		return nil
	}
	return fmt.Errorf("%w: %s micro-USD", ErrEarningsUnpinned, owed)
}

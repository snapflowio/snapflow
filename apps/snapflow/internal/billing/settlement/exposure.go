// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package settlement

import (
	"fmt"
	"math/big"

	"github.com/snapflowio/contracts-go/escrowhash"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

func channelAmounts(channel apiclient.MachineSettlementChannel) (claimed, cumulative *big.Int, err error) {
	if channel.Voucher == nil {
		return new(big.Int), new(big.Int), nil
	}
	if cumulative, err = decodeAmount("cumulative amount", channel.Voucher.CumulativeAmount); err != nil {
		return nil, nil, err
	}
	if claimed, err = decodeAmount("claimed amount", channel.ClaimedAmount); err != nil {
		return nil, nil, err
	}
	return claimed, cumulative, nil
}

func unclaimedOf(channel apiclient.MachineSettlementChannel) (*big.Int, error) {
	claimed, cumulative, err := channelAmounts(channel)
	if err != nil {
		return nil, err
	}
	if cumulative.Cmp(claimed) <= 0 {
		return new(big.Int), nil
	}
	return cumulative.Sub(cumulative, claimed), nil
}

func hostShare(claimed, cumulative *big.Int, markupBps uint16) *big.Int {
	if cumulative.Cmp(claimed) <= 0 {
		return new(big.Int)
	}
	share := new(big.Int).Sub(cumulative, claimed)
	return share.Sub(share, escrowhash.PlatformFeeBetween(claimed, cumulative, markupBps))
}

func floatExcess(channel apiclient.MachineSettlementChannel, maxFloat *big.Int) (*holdCause, error) {
	unclaimed, err := unclaimedOf(channel)
	if err != nil {
		return nil, err
	}
	if unclaimed.Cmp(maxFloat) <= 0 {
		return nil, nil
	}
	return &holdCause{
		reason: apiclient.MachinePaymentHoldReasonFloatExceeded,
		detail: fmt.Sprintf("unclaimed value %s exceeds the host's maximum float %s", unclaimed, maxFloat),
	}, nil
}

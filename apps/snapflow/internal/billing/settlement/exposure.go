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

	"github.com/snapflowio/contracts-go/payoutshash"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const postedDriftToleranceMicroUsd = payoutshash.USDCUnit

func unpostedExcess(accruedUnposted, maxUnposted *big.Int) *holdCause {
	if accruedUnposted.Cmp(maxUnposted) <= 0 {
		return nil
	}
	return &holdCause{
		reason: apiclient.MachinePaymentHoldReasonUnpostedExceeded,
		detail: fmt.Sprintf("earnings not yet posted on-chain, %s, exceed this machine's limit of %s", accruedUnposted, maxUnposted),
	}
}

func postedDrift(reported, onChain *big.Int) error {
	excess := new(big.Int).Sub(reported, onChain)
	if excess.Cmp(big.NewInt(postedDriftToleranceMicroUsd)) <= 0 {
		return nil
	}
	return fmt.Errorf("the API reports %s posted to this host key, but the payouts contract shows %s", reported, onChain)
}

// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package payoutshash

import (
	"fmt"

	"github.com/ethereum/go-ethereum/common"

	"github.com/snapflowio/contracts-go/internal/eip712"
	"github.com/snapflowio/contracts-go/payouts"
)

const payoutAddressType = "PayoutAddress(address host,address payout,uint256 nonce,uint256 deadline)"

func PayoutAddressDigest(domain Domain, change payouts.PayoutAddress) (common.Hash, error) {
	digest, err := domain.typed().TypedDataDigest(
		[]string{"bytes32", "address", "address", "uint256", "uint256"},
		eip712.TypeHash(payoutAddressType), change.Host, change.Payout, change.Nonce, change.Deadline,
	)
	if err != nil {
		return common.Hash{}, fmt.Errorf("payout address digest: %w", err)
	}
	return digest, nil
}

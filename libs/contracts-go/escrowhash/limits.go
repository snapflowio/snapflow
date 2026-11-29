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

package escrowhash

import (
	"math/big"
	"time"
)

const (
	USDCUnit               int64  = 1_000_000
	BPSDenominator         uint16 = 10_000
	MaxMarkupBps           uint16 = 2000
	RelayerSettleWindow           = 24 * time.Hour
	HostExitWindow                = 24 * time.Hour
	MinWithdrawalDelay            = RelayerSettleWindow + HostExitWindow
	MaxWithdrawalDelay            = 7 * 24 * time.Hour
	MinClaimWindow                = RelayerSettleWindow + HostExitWindow
	MaxClaimWindow                = 7 * 24 * time.Hour
	MaxSignerThawPeriod           = 30 * 24 * time.Hour
	MaxSignerLifetime             = 365 * 24 * time.Hour
	MinPayoutChangeDelay          = 48 * time.Hour
	MaxPayoutChangeDelay          = 72 * time.Hour
	ClaimLimitWindow              = time.Hour
	MinClaimLimit                 = 100 * USDCUnit
	SignerBurstHours              = 24
	MaxRelayFee                   = USDCUnit
	MinAutoTopUpInterval          = time.Hour
	MaxBatchSize                  = 20
	BatchItemGas           uint64 = 500_000
	batchItemGasOverhead   uint64 = 10_000
	callGasRetainedDivisor uint64 = 63
	BatchItemGasRequired          = BatchItemGas*(callGasRetainedDivisor+1)/callGasRetainedDivisor +
		batchItemGasOverhead
)

func PlatformFeeOn(cumulative *big.Int, markupBps uint16) *big.Int {
	fee := new(big.Int).Mul(cumulative, new(big.Int).SetUint64(uint64(markupBps)))
	return fee.Quo(fee, new(big.Int).SetUint64(uint64(BPSDenominator)+uint64(markupBps)))
}

func PlatformFeeBetween(claimedBefore, claimedAfter *big.Int, markupBps uint16) *big.Int {
	return new(big.Int).Sub(PlatformFeeOn(claimedAfter, markupBps), PlatformFeeOn(claimedBefore, markupBps))
}

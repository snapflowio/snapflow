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
	"github.com/ethereum/go-ethereum/common"

	"github.com/snapflowio/contracts-go/escrow"
)

type PayoutPin = escrow.PayoutPin

func PayoutChangeMatured(pin PayoutPin, now uint64) bool {
	return pin.EffectiveAt != 0 && pin.EffectiveAt <= now
}

func EffectivePayout(pin PayoutPin, now uint64) (common.Address, bool) {
	payout := pin.Current
	if PayoutChangeMatured(pin, now) {
		payout = pin.Pending
	}
	return payout, payout != common.Address{}
}

func PendingPayoutChange(pin PayoutPin, now uint64) (common.Address, uint64, bool) {
	if pin.EffectiveAt == 0 || PayoutChangeMatured(pin, now) {
		return common.Address{}, 0, false
	}
	return pin.Pending, pin.EffectiveAt, true
}

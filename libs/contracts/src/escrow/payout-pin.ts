/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { type Address, zeroAddress } from 'viem';
import type { PayoutPin } from './contract-types.js';

export function payoutChangeMatured(pin: PayoutPin, now: bigint): boolean {
	return pin.effectiveAt !== 0n && pin.effectiveAt <= now;
}

export function effectivePayout(pin: PayoutPin, now: bigint): Address | null {
	const payout = payoutChangeMatured(pin, now) ? pin.pending : pin.current;
	return payout === zeroAddress ? null : payout;
}

export function pendingPayoutChange(
	pin: PayoutPin,
	now: bigint
): { payout: Address; effectiveAt: bigint } | null {
	if (pin.effectiveAt === 0n || payoutChangeMatured(pin, now)) return null;
	return { payout: pin.pending, effectiveAt: pin.effectiveAt };
}

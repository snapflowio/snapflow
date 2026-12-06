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

export const USDC_UNIT = 1_000_000n;

export const BPS_DENOMINATOR = 10_000;

export const MAX_MARKUP_BPS = 2000;

export const SECONDS_PER_HOUR = 3600n;

const SECONDS_PER_DAY = 86_400n;

export const RELAYER_SETTLE_WINDOW = SECONDS_PER_DAY;

export const HOST_EXIT_WINDOW = SECONDS_PER_DAY;

export const MIN_WITHDRAWAL_DELAY = RELAYER_SETTLE_WINDOW + HOST_EXIT_WINDOW;

export const MAX_WITHDRAWAL_DELAY = 604_800n;

export const MIN_CLAIM_WINDOW = RELAYER_SETTLE_WINDOW + HOST_EXIT_WINDOW;

export const MAX_CLAIM_WINDOW = 604_800n;

export const MAX_SIGNER_THAW_PERIOD = 2_592_000n;

export const MAX_SIGNER_LIFETIME = 31_536_000n;

export const MIN_PAYOUT_CHANGE_DELAY = 172_800n;

export const MAX_PAYOUT_CHANGE_DELAY = 259_200n;

export const CLAIM_LIMIT_WINDOW = SECONDS_PER_HOUR;

export const MIN_CLAIM_LIMIT = 100_000_000n;

export const SIGNER_BURST_HOURS = 24n;

export const MAX_RELAY_FEE = USDC_UNIT;

export const MIN_AUTO_TOP_UP_INTERVAL = 3600;

export const MIN_AUTO_TOP_UPS_PER_DAY = 1;

export const MAX_AUTO_TOP_UPS_PER_DAY = Math.floor(
	Number(SECONDS_PER_DAY) / MIN_AUTO_TOP_UP_INTERVAL
);

export const MAX_BLOCK_DURATION = 7_776_000;

export const MAX_BATCH_SIZE = 20;

export const BATCH_ITEM_GAS = 500_000n;

const BATCH_ITEM_GAS_OVERHEAD = 10_000n;

const CALL_GAS_RETAINED_DIVISOR = 63n;

export const BATCH_ITEM_GAS_REQUIRED =
	(BATCH_ITEM_GAS * (CALL_GAS_RETAINED_DIVISOR + 1n)) /
		CALL_GAS_RETAINED_DIVISOR +
	BATCH_ITEM_GAS_OVERHEAD;

export function batchItemsGas(items: number): bigint {
	return BATCH_ITEM_GAS_REQUIRED * BigInt(items);
}

export function platformFeeOn(cumulative: bigint, markupBps: number): bigint {
	return (cumulative * BigInt(markupBps)) / BigInt(BPS_DENOMINATOR + markupBps);
}

export function platformFeeBetween(
	claimedBefore: bigint,
	claimedAfter: bigint,
	markupBps: number
): bigint {
	return (
		platformFeeOn(claimedAfter, markupBps) -
		platformFeeOn(claimedBefore, markupBps)
	);
}

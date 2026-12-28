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

import {
	CLAIMS_FREEZE_COOLDOWN,
	FRAUD_SUSPENSION_PERIOD,
	MAX_CLAIM_WINDOW,
	MAX_CLAIMS_FREEZE,
	MAX_SIGNER_THAW_PERIOD,
	MAX_WITHDRAWAL_DELAY,
	MIN_CLAIM_WINDOW,
	MIN_WITHDRAWAL_DELAY,
	SIGNER_BURST_HOURS,
} from '@snapflow/contracts/escrow/limits';
import {
	MAX_PAYOUT_CHANGE_DELAY,
	MIN_PAYOUT_CHANGE_DELAY,
	MIN_RELEASE_DELAY,
} from '@snapflow/contracts/payouts/limits';
import {
	SECONDS_PER_DAY,
	SECONDS_PER_HOUR,
} from '../../common/constants/time.constants';
import {
	BASIS_POINTS_PER_PERCENT,
	GPU_PLATFORM_FEE_BASIS_POINTS,
	PLATFORM_FEE_BASIS_POINTS,
} from '../../marketplace/constants/pricing.constants';
import { STORAGE_FREE_GIB } from './storage-allowance.constants';

export const PUBLIC_PRICING = {
	FEE_PERCENT: PLATFORM_FEE_BASIS_POINTS / BASIS_POINTS_PER_PERCENT,
	GPU_FEE_PERCENT: GPU_PLATFORM_FEE_BASIS_POINTS / BASIS_POINTS_PER_PERCENT,
	STORAGE_USD_PER_GIB_MONTH: 0.045,
	STORAGE_FREE_GIB,
	MINIMUM_DEPOSIT_USD: 5,
	HOST_PAYOUT_MINIMUM_USD: 10,
	HOST_TAX_FORM_REQUEST_USD: 1_500,
	EARLY_FAILURE_WINDOW_MINUTES: 10,
	FRAUD_SUSPENSION_DAYS: Number(FRAUD_SUSPENSION_PERIOD) / SECONDS_PER_DAY,
	SUPPLIER_EARNINGS_LOCK_HOURS: Number(MIN_RELEASE_DELAY) / SECONDS_PER_HOUR,
	ESCROW_MAX_CLAIMS_FREEZE_DAYS: MAX_CLAIMS_FREEZE / SECONDS_PER_DAY,
	ESCROW_CLAIMS_FREEZE_COOLDOWN_DAYS: CLAIMS_FREEZE_COOLDOWN / SECONDS_PER_DAY,
	ESCROW_MIN_WITHDRAWAL_DELAY_DAYS:
		Number(MIN_WITHDRAWAL_DELAY) / SECONDS_PER_DAY,
	ESCROW_MAX_WITHDRAWAL_DELAY_DAYS:
		Number(MAX_WITHDRAWAL_DELAY) / SECONDS_PER_DAY,
	ESCROW_MIN_CLAIM_WINDOW_DAYS: Number(MIN_CLAIM_WINDOW) / SECONDS_PER_DAY,
	ESCROW_MAX_CLAIM_WINDOW_DAYS: Number(MAX_CLAIM_WINDOW) / SECONDS_PER_DAY,
	ESCROW_MAX_SIGNER_THAW_DAYS: Number(MAX_SIGNER_THAW_PERIOD) / SECONDS_PER_DAY,
	ESCROW_SIGNER_BURST_HOURS: Number(SIGNER_BURST_HOURS),
	MIN_PAYOUT_CHANGE_DELAY_HOURS:
		Number(MIN_PAYOUT_CHANGE_DELAY) / SECONDS_PER_HOUR,
	MAX_PAYOUT_CHANGE_DELAY_HOURS:
		Number(MAX_PAYOUT_CHANGE_DELAY) / SECONDS_PER_HOUR,
} as const;

export type PublicPricingName = keyof typeof PUBLIC_PRICING;

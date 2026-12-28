/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	PUBLIC_PRICING,
	type PublicPricingName,
} from '@snapflow/schemas/billing/constants/public-pricing.constants';
import { formatPublicUsd } from '@snapflow/schemas/billing/utils/format-public-usd.util';

const ValueUnit = {
	PERCENT: 'percent',
	USD: 'usd',
	GIB: 'gib',
	DAYS: 'days',
	HOURS: 'hours',
	MINUTES: 'minutes',
} as const;

type ValueUnit = (typeof ValueUnit)[keyof typeof ValueUnit];

const VALUE_UNITS: Readonly<Record<PublicPricingName, ValueUnit>> = {
	FEE_PERCENT: ValueUnit.PERCENT,
	GPU_FEE_PERCENT: ValueUnit.PERCENT,
	STORAGE_USD_PER_GIB_MONTH: ValueUnit.USD,
	STORAGE_FREE_GIB: ValueUnit.GIB,
	MINIMUM_DEPOSIT_USD: ValueUnit.USD,
	HOST_PAYOUT_MINIMUM_USD: ValueUnit.USD,
	HOST_TAX_FORM_REQUEST_USD: ValueUnit.USD,
	EARLY_FAILURE_WINDOW_MINUTES: ValueUnit.MINUTES,
	FRAUD_SUSPENSION_DAYS: ValueUnit.DAYS,
	SUPPLIER_EARNINGS_LOCK_HOURS: ValueUnit.HOURS,
	ESCROW_MAX_CLAIMS_FREEZE_DAYS: ValueUnit.DAYS,
	ESCROW_CLAIMS_FREEZE_COOLDOWN_DAYS: ValueUnit.DAYS,
	ESCROW_MIN_WITHDRAWAL_DELAY_DAYS: ValueUnit.DAYS,
	ESCROW_MAX_WITHDRAWAL_DELAY_DAYS: ValueUnit.DAYS,
	ESCROW_MIN_CLAIM_WINDOW_DAYS: ValueUnit.DAYS,
	ESCROW_MAX_CLAIM_WINDOW_DAYS: ValueUnit.DAYS,
	ESCROW_MAX_SIGNER_THAW_DAYS: ValueUnit.DAYS,
	ESCROW_SIGNER_BURST_HOURS: ValueUnit.HOURS,
	MIN_PAYOUT_CHANGE_DELAY_HOURS: ValueUnit.HOURS,
	MAX_PAYOUT_CHANGE_DELAY_HOURS: ValueUnit.HOURS,
};

const FORMATTERS: Readonly<Record<ValueUnit, (value: number) => string>> = {
	[ValueUnit.PERCENT]: (value) => `${value}%`,
	[ValueUnit.USD]: formatPublicUsd,
	[ValueUnit.GIB]: (value) => `${value} GiB`,
	[ValueUnit.DAYS]: (value) => `${value} days`,
	[ValueUnit.HOURS]: (value) => `${value} hours`,
	[ValueUnit.MINUTES]: (value) => `${value} minutes`,
};

export function isPublicValueName(name: string): name is PublicPricingName {
	return Object.hasOwn(PUBLIC_PRICING, name);
}

export function formatPublicValue(name: PublicPricingName): string {
	return FORMATTERS[VALUE_UNITS[name]](PUBLIC_PRICING[name]);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SignerScope as SuggestedScope } from '@snapflow/api-client';
import {
	MAX_SIGNER_LIFETIME,
	type SignerScope,
} from '@snapflow/contracts/escrow';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { type Address, getAddress } from 'viem';
import { formatMicroUsdAmount, usdInputToMicroUsd } from '#lib/utils/usd.ts';

const MINIMUM_DAYS = 1;
const MAXIMUM_DAYS = Math.floor(Number(MAX_SIGNER_LIFETIME) / SECONDS_PER_DAY);
const DAYS_PATTERN = /^\d+$/;

export const INVALID_HOURLY_CAP =
	'Enter the hourly limit as a dollar amount per hour, like 2.50.';
export const INVALID_SPEND_CAP =
	'Enter the total limit as a dollar amount, like 100.';
const INVALID_DAYS = `Enter a whole number of days from ${MINIMUM_DAYS} to ${MAXIMUM_DAYS}.`;

function validDays(value: string): number | null {
	if (!DAYS_PATTERN.test(value.trim())) return null;
	const days = Number(value);
	return days >= MINIMUM_DAYS && days <= MAXIMUM_DAYS ? days : null;
}

function suggestedDays(expiry: string, chainNow: string): number {
	const remaining = Number(expiry) - Number(chainNow);
	return Math.min(
		MAXIMUM_DAYS,
		Math.max(MINIMUM_DAYS, Math.ceil(remaining / SECONDS_PER_DAY))
	);
}

export function microUsdInput(value: string): bigint | null {
	const microUsd = usdInputToMicroUsd(value);
	return microUsd === null ? null : BigInt(microUsd);
}

export class SignerScopeDraft {
	readonly #suggested: () => SuggestedScope;
	readonly #chainNow: () => string;
	hourlyCap = $state('');
	spendCap = $state('');
	days = $state('');

	constructor(suggested: () => SuggestedScope, chainNow: () => string) {
		this.#suggested = suggested;
		this.#chainNow = chainNow;
		this.reset();
	}

	get host(): Address {
		return getAddress(this.#suggested().host);
	}

	readonly error = $derived.by(() => {
		if (microUsdInput(this.hourlyCap) === null) return INVALID_HOURLY_CAP;
		if (microUsdInput(this.spendCap) === null) return INVALID_SPEND_CAP;
		return validDays(this.days) === null ? INVALID_DAYS : null;
	});

	reset = (): void => {
		const suggested = this.#suggested();
		this.hourlyCap = formatMicroUsdAmount(suggested.hourlyCap);
		this.spendCap = formatMicroUsdAmount(suggested.spendCap);
		this.days = String(suggestedDays(suggested.expiry, this.#chainNow()));
	};

	scope(): SignerScope | null {
		const hourlyCap = microUsdInput(this.hourlyCap);
		const spendCap = microUsdInput(this.spendCap);
		const days = validDays(this.days);
		if (hourlyCap === null || spendCap === null || days === null) return null;
		return {
			hourlyCap,
			spendCap,
			expiry: BigInt(this.#chainNow()) + BigInt(days * SECONDS_PER_DAY),
			host: this.host,
		};
	}
}

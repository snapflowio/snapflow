/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SignerScope as SuggestedScope } from '@snapflow/api-client';
import type { SignerScope } from '@snapflow/contracts/escrow';
import {
	INVALID_SIGNER_DAYS,
	signerDaysLeft,
	signerExpiryAfter,
	validSignerDays,
} from '#lib/features/billing/lib/signer/signer-lifetime.ts';
import { formatMicroUsdAmount, usdcInputUnits } from '#lib/utils/usd.ts';
import { FieldReveal } from './field-reveal.svelte.ts';

export const INVALID_HOURLY_CAP =
	'Enter the hourly limit as a dollar amount per hour, like 2.50.';
export const INVALID_SPEND_CAP =
	'Enter the total limit as a dollar amount, like 100.';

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

	readonly reveal = new FieldReveal(() => ({
		hourlyCap: this.hourlyCap,
		spendCap: this.spendCap,
		days: this.days,
	}));
	readonly errors = $derived({
		hourlyCap:
			usdcInputUnits(this.hourlyCap) === null ? INVALID_HOURLY_CAP : null,
		spendCap: usdcInputUnits(this.spendCap) === null ? INVALID_SPEND_CAP : null,
		days: validSignerDays(this.days) === null ? INVALID_SIGNER_DAYS : null,
	});
	readonly error = $derived(
		this.errors.hourlyCap ?? this.errors.spendCap ?? this.errors.days
	);

	reset = (): void => {
		const suggested = this.#suggested();
		this.hourlyCap = formatMicroUsdAmount(suggested.hourlyCap);
		this.spendCap = formatMicroUsdAmount(suggested.spendCap);
		this.days = String(signerDaysLeft(suggested.expiry, this.#chainNow()));
		this.reveal.reset();
	};

	scope(): SignerScope | null {
		const hourlyCap = usdcInputUnits(this.hourlyCap);
		const spendCap = usdcInputUnits(this.spendCap);
		const days = validSignerDays(this.days);
		if (hourlyCap === null || spendCap === null || days === null) return null;
		return {
			hourlyCap,
			spendCap,
			expiry: signerExpiryAfter(days, this.#chainNow()),
		};
	}
}

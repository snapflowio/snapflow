/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	EscrowSignerGrant,
	VoucherDelegation,
} from '@snapflow/api-client';
import { dateUnixSeconds } from '#lib/features/billing/lib/escrow/escrow-terms.ts';
import {
	INVALID_SIGNER_DAYS,
	signerDaysLeft,
	signerExpiryAfter,
	validSignerDays,
} from '#lib/features/billing/lib/signer/signer-lifetime.ts';
import { signerExpiresSoon } from '#lib/features/billing/lib/signer/signer-step.ts';
import {
	INVALID_HOURLY_CAP,
	INVALID_SPEND_CAP,
} from '#lib/features/billing/state/signer-scope-draft.svelte.ts';
import { formatMicroUsdAmount, usdcInputUnits } from '#lib/utils/usd.ts';
import { FieldReveal } from './field-reveal.svelte.ts';

export const SignerLimitChange = {
	Raise: 'raise',
	Extend: 'extend',
	Lower: 'lower',
} as const;

export type SignerLimitChange =
	(typeof SignerLimitChange)[keyof typeof SignerLimitChange];

type SignerLimits = Pick<
	EscrowSignerGrant,
	'hourlyCap' | 'spendCap' | 'expiresAt'
>;
type SignerSuggestion = Pick<
	VoucherDelegation,
	'chainNowSeconds' | 'suggestedSignerScope'
>;

const SPEND_CAP_ONLY_RISES =
	'The total limit can only go up. Stop automatic payments to end them.';
const EXPIRY_ONLY_EXTENDS =
	'Automatic payments can only be extended. Stop them to end them sooner.';
const LOWER_HOURLY_ALONE =
	'Lower the hourly limit on its own, then raise the total limit or extend the payments.';

export class SignerLimitDraft {
	readonly #current: () => SignerLimits;
	readonly #suggestion: () => SignerSuggestion;
	hourlyCap = $state('');
	spendCap = $state('');
	#enteredDays = $state<string | null>(null);

	readonly nextHourlyCap: bigint | null = $derived(
		usdcInputUnits(this.hourlyCap)
	);
	readonly nextSpendCap: bigint | null = $derived(
		usdcInputUnits(this.spendCap)
	);
	readonly nextExpiry: bigint | null = $derived.by(() => {
		const days = validSignerDays(this.days);
		if (days === null) return null;
		return days === this.#daysLeft()
			? dateUnixSeconds(this.#current().expiresAt)
			: signerExpiryAfter(days, this.#suggestion().chainNowSeconds);
	});

	readonly #hourlyDelta = $derived.by(() =>
		this.nextHourlyCap === null
			? null
			: this.nextHourlyCap - BigInt(this.#current().hourlyCap)
	);
	readonly #spendDelta = $derived.by(() =>
		this.nextSpendCap === null
			? null
			: this.nextSpendCap - BigInt(this.#current().spendCap)
	);
	readonly #expiryDelta = $derived.by(() =>
		this.nextExpiry === null
			? null
			: this.nextExpiry - dateUnixSeconds(this.#current().expiresAt)
	);

	readonly errors = $derived.by(() => {
		const hourly = this.#hourlyDelta;
		const spend = this.#spendDelta;
		const expiry = this.#expiryDelta;
		const lowersAlongside =
			hourly !== null &&
			hourly < 0n &&
			((spend !== null && spend > 0n) || (expiry !== null && expiry > 0n));
		let hourlyCap: string | null = null;
		if (hourly === null) hourlyCap = INVALID_HOURLY_CAP;
		else if (lowersAlongside) hourlyCap = LOWER_HOURLY_ALONE;
		let spendCap: string | null = null;
		if (spend === null) spendCap = INVALID_SPEND_CAP;
		else if (spend < 0n) spendCap = SPEND_CAP_ONLY_RISES;
		let days: string | null = null;
		if (expiry === null) days = INVALID_SIGNER_DAYS;
		else if (expiry < 0n) days = EXPIRY_ONLY_EXTENDS;
		return { hourlyCap, spendCap, days };
	});
	readonly error: string | null = $derived(
		this.errors.hourlyCap ?? this.errors.spendCap ?? this.errors.days
	);
	readonly reveal = new FieldReveal(() => ({
		hourlyCap: this.hourlyCap,
		spendCap: this.spendCap,
		days: this.days,
	}));

	readonly change: SignerLimitChange | null = $derived.by(() => {
		const hourly = this.#hourlyDelta;
		const spend = this.#spendDelta;
		const expiry = this.#expiryDelta;
		if (
			this.error !== null ||
			hourly === null ||
			spend === null ||
			expiry === null
		) {
			return null;
		}
		if (hourly < 0n) return SignerLimitChange.Lower;
		if (hourly > 0n || spend > 0n) return SignerLimitChange.Raise;
		return expiry > 0n ? SignerLimitChange.Extend : null;
	});

	constructor(current: () => SignerLimits, suggestion: () => SignerSuggestion) {
		this.#current = current;
		this.#suggestion = suggestion;
		this.reset();
	}

	get days(): string {
		return this.#enteredDays ?? String(this.#startingDays());
	}

	set days(value: string) {
		this.#enteredDays = value;
	}

	#daysLeft(): number {
		return signerDaysLeft(
			dateUnixSeconds(this.#current().expiresAt),
			this.#suggestion().chainNowSeconds
		);
	}

	#startingDays(): number {
		const { chainNowSeconds, suggestedSignerScope } = this.#suggestion();
		const left = this.#daysLeft();
		const lowering = this.#hourlyDelta !== null && this.#hourlyDelta < 0n;
		return !lowering && signerExpiresSoon(this.#current(), chainNowSeconds)
			? Math.max(
					left,
					signerDaysLeft(suggestedSignerScope.expiry, chainNowSeconds)
				)
			: left;
	}

	reset = (): void => {
		const current = this.#current();
		this.hourlyCap = formatMicroUsdAmount(current.hourlyCap);
		this.spendCap = formatMicroUsdAmount(current.spendCap);
		this.#enteredDays = null;
		this.reveal.reset();
	};
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowSignerGrant } from '@snapflow/api-client';
import {
	INVALID_HOURLY_CAP,
	INVALID_SPEND_CAP,
} from '#lib/features/billing/state/signer-scope-draft.svelte.ts';
import { formatMicroUsdAmount, usdcInputUnits } from '#lib/utils/usd.ts';

export const SignerLimitChange = {
	Raise: 'raise',
	Lower: 'lower',
} as const;

export type SignerLimitChange =
	(typeof SignerLimitChange)[keyof typeof SignerLimitChange];

type SignerLimits = Pick<EscrowSignerGrant, 'hourlyCap' | 'spendCap'>;

const SPEND_CAP_ONLY_RISES =
	'The total limit can only go up. Stop automatic payments to end them.';
const LOWER_HOURLY_ALONE =
	'Lower the hourly limit on its own, then raise the total limit.';

export class SignerLimitDraft {
	readonly #current: () => SignerLimits;
	hourlyCap = $state('');
	spendCap = $state('');

	readonly nextHourlyCap: bigint | null = $derived(
		usdcInputUnits(this.hourlyCap)
	);
	readonly nextSpendCap: bigint | null = $derived(
		usdcInputUnits(this.spendCap)
	);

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

	readonly error: string | null = $derived.by(() => {
		if (this.#hourlyDelta === null) return INVALID_HOURLY_CAP;
		if (this.#spendDelta === null) return INVALID_SPEND_CAP;
		if (this.#spendDelta < 0n) return SPEND_CAP_ONLY_RISES;
		return this.#hourlyDelta < 0n && this.#spendDelta > 0n
			? LOWER_HOURLY_ALONE
			: null;
	});

	readonly change: SignerLimitChange | null = $derived.by(() => {
		const hourly = this.#hourlyDelta;
		const spend = this.#spendDelta;
		if (this.error !== null || hourly === null || spend === null) return null;
		if (hourly < 0n) return SignerLimitChange.Lower;
		return hourly > 0n || spend > 0n ? SignerLimitChange.Raise : null;
	});

	readonly ready = $derived(this.change !== null);

	constructor(current: () => SignerLimits) {
		this.#current = current;
		this.reset();
	}

	reset = (): void => {
		const current = this.#current();
		this.hourlyCap = formatMicroUsdAmount(current.hourlyCap);
		this.spendCap = formatMicroUsdAmount(current.spendCap);
	};
}

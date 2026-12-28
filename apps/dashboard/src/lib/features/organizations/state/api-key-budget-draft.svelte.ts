/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ApiKeyBudget, UpdateApiKeyBudget } from '@snapflow/api-client';
import {
	MAXIMUM_CONCURRENT_SANDBOXES,
	MINIMUM_CONCURRENT_SANDBOXES,
} from '@snapflow/schemas/billing/constants/api-key-budget.constants';
import { parseWholeNumber } from '#lib/utils/format.ts';
import { formatMicroUsdAmount, usdInputToMicroUsd } from '#lib/utils/usd.ts';

const INVALID_SPEND_LIMIT = 'Enter a dollar amount, like 50, or leave it empty';
const INVALID_CONCURRENCY = `Enter a whole number from ${MINIMUM_CONCURRENT_SANDBOXES} to ${MAXIMUM_CONCURRENT_SANDBOXES}, or leave it empty`;

function concurrencyOf(value: string): number | null | undefined {
	if (value.trim() === '') return null;
	return (
		parseWholeNumber(
			value,
			MINIMUM_CONCURRENT_SANDBOXES,
			MAXIMUM_CONCURRENT_SANDBOXES
		) ?? undefined
	);
}

function spendLimitOf(value: string): string | null | undefined {
	if (value.trim() === '') return null;
	return usdInputToMicroUsd(value) ?? undefined;
}

export class ApiKeyBudgetDraft {
	readonly #budget: () => ApiKeyBudget;
	spendLimit = $state('');
	maxConcurrent = $state('');
	#saved = $state.raw({ spendLimit: '', maxConcurrent: '' });

	readonly spendLimitError = $derived(
		spendLimitOf(this.spendLimit) === undefined ? INVALID_SPEND_LIMIT : null
	);
	readonly maxConcurrentError = $derived(
		concurrencyOf(this.maxConcurrent) === undefined ? INVALID_CONCURRENCY : null
	);
	readonly valid = $derived(
		this.spendLimitError === null && this.maxConcurrentError === null
	);
	readonly dirty = $derived(
		this.spendLimit !== this.#saved.spendLimit ||
			this.maxConcurrent !== this.#saved.maxConcurrent
	);

	constructor(budget: () => ApiKeyBudget) {
		this.#budget = budget;
		this.reset();
	}

	reset = (): void => {
		const budget = this.#budget();
		this.spendLimit =
			budget.computeSpendLimitMicroUsd === null
				? ''
				: formatMicroUsdAmount(budget.computeSpendLimitMicroUsd);
		this.maxConcurrent =
			budget.maxConcurrentSandboxes === null
				? ''
				: String(budget.maxConcurrentSandboxes);
		this.#saved = {
			spendLimit: this.spendLimit,
			maxConcurrent: this.maxConcurrent,
		};
	};

	body(): UpdateApiKeyBudget | null {
		const computeSpendLimitMicroUsd = spendLimitOf(this.spendLimit);
		const maxConcurrentSandboxes = concurrencyOf(this.maxConcurrent);
		if (
			computeSpendLimitMicroUsd === undefined ||
			maxConcurrentSandboxes === undefined
		)
			return null;
		return { computeSpendLimitMicroUsd, maxConcurrentSandboxes };
	}
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { QuotaTier } from '@snapflow/api-client';
import { hasEveryField } from '#lib/features/admin/lib/forms/quantity-form.svelte.ts';
import {
	QUOTA_TIER_DEPOSIT_FIELDS,
	QUOTA_TIER_LIMIT_FIELDS,
	type QuotaTierDepositKey,
	type QuotaTierLimitKey,
} from '#lib/features/admin/lib/settings/quota-tier-fields.ts';
import { parseWholeNumber, WHOLE_NUMBER_MESSAGE } from '#lib/utils/format.ts';

interface NamedField<TName extends string> {
	name: TName;
}

function quantityInputs<TName extends string>(
	fields: readonly NamedField<TName>[],
	values: Record<TName, number>
): Partial<Record<TName, string>> {
	const inputs: Partial<Record<TName, string>> = {};
	for (const field of fields) inputs[field.name] = String(values[field.name]);
	return inputs;
}

function parsedQuantities<TName extends string>(
	fields: readonly NamedField<TName>[],
	inputs: Partial<Record<TName, string>>
): Record<TName, number> | null {
	const parsed: Partial<Record<TName, number>> = {};
	for (const field of fields) {
		const value = parseWholeNumber(inputs[field.name] ?? '');
		if (value === null) return null;
		parsed[field.name] = value;
	}
	return hasEveryField(parsed, fields) ? parsed : null;
}

export function quotaTierInputError(text: string | undefined): string | null {
	return parseWholeNumber(text ?? '') === null ? WHOLE_NUMBER_MESSAGE : null;
}

function inputsChanged<TName extends string>(
	fields: readonly NamedField<TName>[],
	inputs: Partial<Record<TName, string>>,
	initial: Partial<Record<TName, string>>
): boolean {
	return fields.some((field) => inputs[field.name] !== initial[field.name]);
}

export class QuotaTierDraft {
	readonly #number: number;
	readonly #initial: QuotaTier;
	requiresVerifiedEmail: boolean;
	deposits: Partial<Record<QuotaTierDepositKey, string>>;
	limits: Partial<Record<QuotaTierLimitKey, string>>;

	constructor(tier: () => QuotaTier) {
		const initial = tier();
		this.#number = initial.tier;
		this.#initial = initial;
		this.requiresVerifiedEmail = $state(initial.requiresVerifiedEmail);
		this.deposits = $state(quantityInputs(QUOTA_TIER_DEPOSIT_FIELDS, initial));
		this.limits = $state(
			quantityInputs(QUOTA_TIER_LIMIT_FIELDS, initial.limits)
		);
	}

	readonly dirty: boolean = $derived.by(
		() =>
			this.requiresVerifiedEmail !== this.#initial.requiresVerifiedEmail ||
			inputsChanged(
				QUOTA_TIER_DEPOSIT_FIELDS,
				this.deposits,
				quantityInputs(QUOTA_TIER_DEPOSIT_FIELDS, this.#initial)
			) ||
			inputsChanged(
				QUOTA_TIER_LIMIT_FIELDS,
				this.limits,
				quantityInputs(QUOTA_TIER_LIMIT_FIELDS, this.#initial.limits)
			)
	);

	readonly tier: QuotaTier | null = $derived.by(() => {
		const deposits = parsedQuantities(QUOTA_TIER_DEPOSIT_FIELDS, this.deposits);
		const limits = parsedQuantities(QUOTA_TIER_LIMIT_FIELDS, this.limits);
		if (!(deposits && limits)) return null;
		return {
			tier: this.#number,
			requiresVerifiedEmail: this.requiresVerifiedEmail,
			...deposits,
			limits,
		};
	});
}

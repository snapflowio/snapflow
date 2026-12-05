/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { QuotaTier } from '@snapflow/api-client';
import { DECIMAL_STRING_PATTERN } from '@snapflow/schemas/common/constants/string-patterns.constants';
import {
	QUOTA_TIER_DEPOSIT_FIELDS,
	QUOTA_TIER_LIMIT_FIELDS,
	type QuotaTierDepositKey,
	type QuotaTierLimitKey,
} from '#lib/features/admin/lib/settings/quota-tier-fields.ts';

const QUOTA_TIER_INPUT_ERROR = 'Enter a whole number';

interface NamedField<TName extends string> {
	name: TName;
}

function parseQuantity(text: string): number | null {
	const trimmed = text.trim();
	if (!DECIMAL_STRING_PATTERN.test(trimmed)) return null;
	const value = Number(trimmed);
	return Number.isSafeInteger(value) ? value : null;
}

function hasEveryField<TName extends string, TValue>(
	values: Partial<Record<TName, TValue>>,
	fields: readonly NamedField<TName>[]
): values is Record<TName, TValue> {
	return fields.every((field) => values[field.name] !== undefined);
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
		const value = parseQuantity(inputs[field.name] ?? '');
		if (value === null) return null;
		parsed[field.name] = value;
	}
	return hasEveryField(parsed, fields) ? parsed : null;
}

export function quotaTierInputError(text: string | undefined): string | null {
	return parseQuantity(text ?? '') === null ? QUOTA_TIER_INPUT_ERROR : null;
}

export class QuotaTierDraft {
	readonly #number: number;
	requiresVerifiedEmail: boolean;
	deposits: Partial<Record<QuotaTierDepositKey, string>>;
	limits: Partial<Record<QuotaTierLimitKey, string>>;

	constructor(tier: () => QuotaTier) {
		const initial = tier();
		this.#number = initial.tier;
		this.requiresVerifiedEmail = $state(initial.requiresVerifiedEmail);
		this.deposits = $state(quantityInputs(QUOTA_TIER_DEPOSIT_FIELDS, initial));
		this.limits = $state(
			quantityInputs(QUOTA_TIER_LIMIT_FIELDS, initial.limits)
		);
	}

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

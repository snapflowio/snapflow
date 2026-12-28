/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	UK_VAT_NUMBER,
	VAT_NUMBER_SEPARATOR_PATTERN,
} from '../../constants/billing-profile.constants';

export const UkVatNumberKind = {
	REGISTRATION: 'registration',
	AUTHORITY: 'authority',
} as const;

export type UkVatNumber =
	| { readonly kind: typeof UkVatNumberKind.REGISTRATION; readonly vrn: string }
	| { readonly kind: typeof UkVatNumberKind.AUTHORITY };

function hasValidCheckDigits(registration: string): boolean {
	const digits = [...registration].map(Number);
	const weighted = UK_VAT_NUMBER.WEIGHTS.reduce(
		(sum, weight, index) => sum + weight * (digits[index] ?? 0),
		0
	);
	const total =
		weighted + Number(registration.slice(-UK_VAT_NUMBER.CHECK_DIGITS));
	return (
		total % UK_VAT_NUMBER.MODULUS === 0 ||
		(total + UK_VAT_NUMBER.MODULUS_9755_OFFSET) % UK_VAT_NUMBER.MODULUS === 0
	);
}

export function parseUkVatNumber(vatId: string): UkVatNumber | null {
	const compact = vatId
		.replace(VAT_NUMBER_SEPARATOR_PATTERN, '')
		.toUpperCase()
		.replace(UK_VAT_NUMBER.PREFIX_PATTERN, '');
	if (UK_VAT_NUMBER.AUTHORITY_PATTERN.test(compact)) {
		return { kind: UkVatNumberKind.AUTHORITY };
	}
	if (!UK_VAT_NUMBER.STANDARD_PATTERN.test(compact)) return null;
	return hasValidCheckDigits(
		compact.slice(0, UK_VAT_NUMBER.REGISTRATION_DIGITS)
	)
		? { kind: UkVatNumberKind.REGISTRATION, vrn: compact }
		: null;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAX_SIGNER_LIFETIME } from '@snapflow/contracts/escrow';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { parseWholeNumber } from '#lib/utils/format.ts';

const MINIMUM_DAYS = 1;
const MAXIMUM_DAYS = Math.floor(Number(MAX_SIGNER_LIFETIME) / SECONDS_PER_DAY);

export const INVALID_SIGNER_DAYS = `Enter a whole number of days from ${MINIMUM_DAYS} to ${MAXIMUM_DAYS}.`;

export function validSignerDays(value: string): number | null {
	return parseWholeNumber(value, MINIMUM_DAYS, MAXIMUM_DAYS);
}

export function signerDaysLeft(
	expiry: string | bigint,
	chainNow: string
): number {
	const remaining = Number(expiry) - Number(chainNow);
	return Math.min(
		MAXIMUM_DAYS,
		Math.max(MINIMUM_DAYS, Math.ceil(remaining / SECONDS_PER_DAY))
	);
}

export function signerExpiryAfter(days: number, chainNow: string): bigint {
	return BigInt(chainNow) + BigInt(days * SECONDS_PER_DAY);
}

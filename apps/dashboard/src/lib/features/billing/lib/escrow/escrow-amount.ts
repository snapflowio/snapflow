/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EscrowAccount } from '@snapflow/api-client';
import { SECONDS_PER_HOUR } from '@snapflow/contracts/escrow';
import { formatUsd, MICRO_USD_PER_USD } from '#lib/utils/usd.ts';
import type { DepositLimit } from '../funding/deposit-limit.ts';

const SMALL_DEPOSIT_USD = 20n;
const MEDIUM_DEPOSIT_USD = 50n;
const LARGE_DEPOSIT_USD = 100n;
const LARGEST_DEPOSIT_USD = 250n;

export const DEPOSIT_PRESETS_MICRO_USD = [
	SMALL_DEPOSIT_USD * MICRO_USD_PER_USD,
	MEDIUM_DEPOSIT_USD * MICRO_USD_PER_USD,
	LARGE_DEPOSIT_USD * MICRO_USD_PER_USD,
	LARGEST_DEPOSIT_USD * MICRO_USD_PER_USD,
] as const;

type RunwayAccount = Pick<
	EscrowAccount,
	'burnMicroUsdPerHour' | 'diskReserveMicroUsd' | 'owedMicroUsd'
>;

const ZERO_AMOUNT_MESSAGE = 'Enter an amount above $0.';

export function belowMinimumMessage(minimum: bigint): string {
	return `The smallest deposit is ${formatUsd(minimum.toString())}.`;
}

export function amountError(
	amount: bigint | null,
	maximum: bigint | undefined | null,
	aboveMaximumMessage: string
): string | null {
	if (amount === null) return null;
	if (amount <= 0n) return ZERO_AMOUNT_MESSAGE;
	return maximum !== undefined && maximum !== null && amount > maximum
		? aboveMaximumMessage
		: null;
}

export function presetDisabledReason(
	preset: bigint,
	minimum: bigint | null,
	limit: DepositLimit | null
): string | undefined {
	if (minimum !== null && preset < minimum) return belowMinimumMessage(minimum);
	if (limit !== null && preset > limit.room) return limit.aboveRoomMessage;
	return undefined;
}

export function runwayAfterSeconds(
	availableMicroUsd: bigint,
	account: RunwayAccount
): bigint | null {
	const burn = BigInt(account.burnMicroUsdPerHour);
	if (burn <= 0n) return null;
	const usable =
		availableMicroUsd -
		BigInt(account.diskReserveMicroUsd) -
		BigInt(account.owedMicroUsd);
	return usable > 0n ? (usable * SECONDS_PER_HOUR) / burn : 0n;
}

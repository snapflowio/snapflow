/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { BillingOverview, EscrowAccount } from '@snapflow/api-client';
import { DISPLAY_LOCALE, formatDate } from '#lib/utils/format.ts';
import { formatUsd, hasMicroUsd, MICRO_USD_PER_USD } from '#lib/utils/usd.ts';

type Funding = BillingOverview['funding'];

export interface FundingReturn {
	requiredMicroUsd: bigint;
	depositMicroUsd: bigint;
}

const PART_LIST = new Intl.ListFormat(DISPLAY_LOCALE, { type: 'conjunction' });
const STOPPED = 'Sandboxes were archived and services stopped.';

function wholeUsd(amount: bigint): bigint {
	return (
		((amount + MICRO_USD_PER_USD - 1n) / MICRO_USD_PER_USD) * MICRO_USD_PER_USD
	);
}

export function fundingReturn(
	funding: Funding | undefined
): FundingReturn | null {
	if (funding?.returnMicroUsd === undefined) return null;
	const requiredMicroUsd = BigInt(funding.returnMicroUsd);
	const missing = requiredMicroUsd - BigInt(funding.spendableMicroUsd);
	return {
		requiredMicroUsd,
		depositMicroUsd:
			missing > 0n
				? wholeUsd(missing + BigInt(funding.currentBurnMicroUsdPerHour))
				: 0n,
	};
}

function returnParts(
	{ requiredMicroUsd }: FundingReturn,
	storageOwedMicroUsd: string,
	diskReserveMicroUsd: string
): string {
	const running =
		requiredMicroUsd -
		BigInt(storageOwedMicroUsd) -
		BigInt(diskReserveMicroUsd);
	const parts = [
		{ amount: storageOwedMicroUsd, use: 'owed for storage' },
		{ amount: diskReserveMicroUsd, use: 'set aside for your disks' },
		{ amount: running.toString(), use: 'to run again' },
	]
		.filter(({ amount }) => hasMicroUsd(amount))
		.map(({ amount, use }) => `${formatUsd(amount)} ${use}`);
	return PART_LIST.format(parts);
}

function returnSentence(
	funding: Funding,
	account: EscrowAccount | undefined
): string {
	const back = fundingReturn(funding);
	if (!back) return 'Deposit to start them again.';
	if (back.depositMicroUsd === 0n) {
		return 'The balance covers them again, so they start shortly.';
	}
	const deposit = `Deposit ${formatUsd(back.depositMicroUsd.toString())} to start them again.`;
	return account
		? `${deposit} The balance must hold ${returnParts(back, funding.storageOwedMicroUsd, account.diskReserveMicroUsd)}.`
		: deposit;
}

function reachesMonthlyLimit({ funding, month }: BillingOverview): boolean {
	return (
		month.limitMicroUsd !== undefined &&
		hasMicroUsd(funding.storageOwedMicroUsd) &&
		BigInt(month.actualMicroUsd) + BigInt(funding.storageOwedMicroUsd) >=
			BigInt(month.limitMicroUsd)
	);
}

export function computeStoppedDescription(
	overview: BillingOverview,
	account: EscrowAccount | undefined
): string {
	const { funding } = overview;
	return [
		STOPPED,
		returnSentence(funding, account),
		reachesMonthlyLimit(overview) &&
			'The storage owed reaches your monthly limit, so raise the limit too.',
		funding.disksReleaseAt &&
			`Disks are released on ${formatDate(funding.disksReleaseAt)}.`,
		funding.storedDataDeleteAt &&
			`The oldest stored data above the free allowance is deleted on ${formatDate(funding.storedDataDeleteAt)}.`,
	]
		.filter(Boolean)
		.join(' ');
}

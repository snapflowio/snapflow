/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostPayout } from '@snapflow/api-client';
import {
	type CsvRow,
	csvDocument,
} from '@snapflow/schemas/common/utils/csv.util';
import { formatMonthKey } from '#lib/features/billing/lib/billing-usage-period.ts';
import { formatMicroUsdAmount } from '#lib/utils/usd.ts';

const PAYOUT_ROW = 'Payout';
const CLAIM_ROW = 'Earning';
const UNKNOWN_MACHINE = 'Retired key';

const CSV_HEADER = [
	'Type',
	'Date (UTC)',
	'Machine',
	'Channel',
	'Amount (USDC)',
	'Network fee (USDC)',
	'You received (USDC)',
	'Payout wallet',
	'Transaction',
] as const;

type StatementRow = CsvRow<(typeof CSV_HEADER)[number]>;

export function statementMonthLabel(key: string): string {
	return formatMonthKey(key).toUpperCase();
}

export function statementFilename(key: string): string {
	return `snapflow-earnings-${key}.csv`;
}

function payoutRows(payout: HostPayout): StatementRow[] {
	const machine = payout.machineName ?? UNKNOWN_MACHINE;
	return [
		{
			Type: PAYOUT_ROW,
			'Date (UTC)': payout.paidAt,
			Machine: machine,
			Channel: '',
			'Amount (USDC)': formatMicroUsdAmount(payout.grossMicroUsd),
			'Network fee (USDC)': formatMicroUsdAmount(payout.feeMicroUsd),
			'You received (USDC)': formatMicroUsdAmount(payout.netMicroUsd),
			'Payout wallet': payout.payoutAddress,
			Transaction: payout.transactionHash,
		},
		...payout.claims.map((claim) => ({
			Type: CLAIM_ROW,
			'Date (UTC)': claim.claimedAt,
			Machine: machine,
			Channel: claim.channelId,
			'Amount (USDC)': formatMicroUsdAmount(claim.amountMicroUsd),
			'Network fee (USDC)': '',
			'You received (USDC)': '',
			'Payout wallet': '',
			Transaction: claim.transactionHash,
		})),
	];
}

export function statementCsv(payouts: readonly HostPayout[]): string {
	return csvDocument(payouts.flatMap(payoutRows), { columns: CSV_HEADER });
}

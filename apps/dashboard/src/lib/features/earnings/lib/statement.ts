/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	EarningsPostingStatus,
	type HostEarningsWithdrawal,
	type HostPosting,
	type HostReduction,
} from '@snapflow/api-client';
import {
	type CsvRow,
	csvDocument,
} from '@snapflow/schemas/common/utils/csv.util';
import type { HostEarningsWindow } from '#lib/api/settlement/host-earnings.ts';
import { formatMonthKey } from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import { formatMicroUsdAmount, hasMicroUsd } from '#lib/utils/usd.ts';
import {
	REDUCTION_REASON_LABEL,
	WITHDRAWAL_SOURCE_STATUS,
} from './earnings-status.ts';

const StatementRowType = {
	Posting: 'posting',
	Unlock: 'unlock',
	Reduction: 'reduction',
	Withdrawal: 'withdrawal',
} as const;

const CSV_HEADER = [
	'Date (UTC)',
	'Type',
	'Machine',
	'Amount (USDC)',
	'Relay fee (USDC)',
	'Reason',
	'Reference',
	'Transaction',
] as const;

type StatementRow = CsvRow<(typeof CSV_HEADER)[number]>;

export type StatementWindow = HostEarningsWindow;

export interface StatementSource {
	postings: readonly HostPosting[];
	reductions: readonly HostReduction[];
	withdrawals: readonly HostEarningsWithdrawal[];
	machineName: (machineId: string | null) => string;
}

export function statementMonthLabel(key: string): string {
	return formatMonthKey(key).toUpperCase();
}

export function statementFilename(key: string): string {
	return `snapflow-earnings-${key}.csv`;
}

function inWindow(at: string | null, window: StatementWindow): at is string {
	if (!at) return false;
	const time = Date.parse(at);
	return time >= Date.parse(window.from) && time <= Date.parse(window.to);
}

function postingRows(
	posting: HostPosting,
	machine: string,
	window: StatementWindow
): StatementRow[] {
	if (posting.status !== EarningsPostingStatus.Confirmed) return [];
	const row = {
		Machine: machine,
		'Amount (USDC)': formatMicroUsdAmount(posting.amountMicroUsd),
		'Relay fee (USDC)': '',
		Reason: '',
		Reference: posting.id,
		Transaction: '',
	};
	return [
		...(inWindow(posting.postedAt, window)
			? [
					{
						...row,
						'Date (UTC)': posting.postedAt,
						Type: StatementRowType.Posting,
					},
				]
			: []),
		...(inWindow(posting.unlockAt, window)
			? [
					{
						...row,
						'Date (UTC)': posting.unlockAt,
						Type: StatementRowType.Unlock,
					},
				]
			: []),
	];
}

function reductionRows(
	reduction: HostReduction,
	window: StatementWindow
): StatementRow[] {
	const { reducedMicroUsd, settledAt } = reduction;
	if (reducedMicroUsd === null || !hasMicroUsd(reducedMicroUsd)) return [];
	if (!inWindow(settledAt, window)) return [];
	return [
		{
			'Date (UTC)': settledAt,
			Type: StatementRowType.Reduction,
			Machine: '',
			'Amount (USDC)': formatMicroUsdAmount(reducedMicroUsd),
			'Relay fee (USDC)': '',
			Reason: REDUCTION_REASON_LABEL[reduction.reason],
			Reference: reduction.ref,
			Transaction: '',
		},
	];
}

function withdrawalRow(withdrawal: HostEarningsWithdrawal): StatementRow {
	return {
		'Date (UTC)': withdrawal.at,
		Type: StatementRowType.Withdrawal,
		Machine: '',
		'Amount (USDC)': formatMicroUsdAmount(withdrawal.amountMicroUsd),
		'Relay fee (USDC)': formatMicroUsdAmount(withdrawal.relayFeeMicroUsd),
		Reason: WITHDRAWAL_SOURCE_STATUS[withdrawal.source].label,
		Reference: withdrawal.id,
		Transaction: withdrawal.transactionHash,
	};
}

export function statementCsv(
	source: StatementSource,
	window: StatementWindow
): string {
	const rows = [
		...source.postings.flatMap((posting) =>
			postingRows(posting, source.machineName(posting.machineId), window)
		),
		...source.reductions.flatMap((reduction) =>
			reductionRows(reduction, window)
		),
		...source.withdrawals
			.filter((withdrawal) => inWindow(withdrawal.at, window))
			.map(withdrawalRow),
	].toSorted((left, right) =>
		left['Date (UTC)'].localeCompare(right['Date (UTC)'])
	);
	return csvDocument(rows, { columns: CSV_HEADER });
}

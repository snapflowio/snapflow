/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MicroUsd } from '../../../common/values/micro-usd.value';
import {
	BillingLedgerAccountCode,
	BillingLedgerSourceType,
} from '../../constants/billing.constants';
import { STATEMENT_MONTH_PATTERN } from '../../constants/billing-statement.constants';
import type { BillingResourceUsageDto } from '../../dto/billing-resource.dto';
import type {
	BillingStatementCustomerDto,
	BillingStatementHostDto,
	BillingStatementSummaryDto,
} from '../../dto/billing-statement.dto';
import {
	ESCROW_MEMO_ACCOUNT_CODES,
	type HostStatementTotals,
	type StatementTotalRow,
	type StatementUsageSplit,
} from '../../queries/billing-statement.query';
import { utcBillingMonth } from '../billing-period.util';

const CHARGE_SOURCE_TYPES = [
	BillingLedgerSourceType.LINE_USAGE,
	BillingLedgerSourceType.STORAGE_CHARGE,
] as const;

const MONTH_DIGITS = 2;
const MONTH_PAD = '0';
const MONTH_OFFSET = 1;
const FIRST_DAY_OF_MONTH = 1;

interface StatementPeriod {
	month: string;
	periodStart: Date;
	periodEnd: Date;
}

interface CustomerStatementInput {
	totals: readonly StatementTotalRow[];
	openingEscrowMicroUsd: MicroUsd;
	openingOwedMicroUsd: MicroUsd;
	usage: StatementUsageSplit;
	refundsMicroUsd: MicroUsd;
	usageByResource: BillingResourceUsageDto[];
}

function matching(
	rows: readonly StatementTotalRow[],
	accountCode: string,
	sourceTypes: readonly string[]
): StatementTotalRow[] {
	return rows.filter(
		(row) =>
			row.accountCode === accountCode && sourceTypes.includes(row.sourceType)
	);
}

function total(
	rows: readonly StatementTotalRow[],
	accountCode: string,
	sourceTypes: readonly string[]
): MicroUsd {
	return MicroUsd.sum(
		matching(rows, accountCode, sourceTypes).map((row) => row.amountMicroUsd)
	);
}

function tax(
	rows: readonly StatementTotalRow[],
	accountCode: string,
	sourceTypes: readonly string[]
): MicroUsd {
	return MicroUsd.sum(
		matching(rows, accountCode, sourceTypes).map((row) => row.taxMicroUsd)
	);
}

function accountsTotal(
	rows: readonly StatementTotalRow[],
	accountCodes: readonly string[]
): MicroUsd {
	return MicroUsd.sum(
		rows
			.filter((row) => accountCodes.includes(row.accountCode))
			.map((row) => row.amountMicroUsd)
	);
}

function escrowTotal(
	rows: readonly StatementTotalRow[],
	sourceType: string
): MicroUsd {
	return MicroUsd.sum(
		ESCROW_MEMO_ACCOUNT_CODES.map((accountCode) =>
			total(rows, accountCode, [sourceType])
		)
	);
}

export function formatStatementMonth(date: Date): string {
	const month = String(date.getUTCMonth() + MONTH_OFFSET).padStart(
		MONTH_DIGITS,
		MONTH_PAD
	);
	return `${date.getUTCFullYear()}-${month}`;
}

export function parseStatementMonth(month: string): StatementPeriod | null {
	const match = STATEMENT_MONTH_PATTERN.exec(month);
	if (!match) return null;
	const periodStart = new Date(
		Date.UTC(
			Number(match[1]),
			Number(match[2]) - MONTH_OFFSET,
			FIRST_DAY_OF_MONTH
		)
	);
	return { month, periodStart, periodEnd: utcBillingMonth(periodStart).end };
}

export function statementSummary(
	period: StatementPeriod,
	now: Date
): BillingStatementSummaryDto {
	return {
		month: period.month,
		periodStart: period.periodStart.toISOString(),
		periodEnd: period.periodEnd.toISOString(),
		open: now < period.periodEnd,
	};
}

export function statementPeriods(
	firstActivity: Date | null,
	now: Date
): StatementPeriod[] {
	const last = utcBillingMonth(now).start;
	const periods: StatementPeriod[] = [];
	for (
		let period = utcBillingMonth(
			firstActivity && firstActivity < now ? firstActivity : now
		);
		period.start <= last;
		period = utcBillingMonth(period.end)
	) {
		periods.push({
			month: formatStatementMonth(period.start),
			periodStart: period.start,
			periodEnd: period.end,
		});
	}
	return periods.reverse();
}

export function customerStatement(
	input: CustomerStatementInput
): BillingStatementCustomerDto {
	const owed = BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED;
	const rows = input.totals;
	const { computeMicroUsd, disksMicroUsd } = input.usage;
	return {
		openingEscrowMicroUsd: input.openingEscrowMicroUsd.toString(),
		closingEscrowMicroUsd: input.openingEscrowMicroUsd
			.add(accountsTotal(rows, ESCROW_MEMO_ACCOUNT_CODES))
			.toString(),
		depositsMicroUsd: escrowTotal(
			rows,
			BillingLedgerSourceType.ESCROW_DEPOSIT
		).toString(),
		withdrawalsMicroUsd: escrowTotal(
			rows,
			BillingLedgerSourceType.ESCROW_WITHDRAWAL
		)
			.absolute()
			.toString(),
		paidMicroUsd: total(rows, owed, [BillingLedgerSourceType.ESCROW_CLAIM])
			.absolute()
			.toString(),
		openingOwedMicroUsd: input.openingOwedMicroUsd.toString(),
		closingOwedMicroUsd: input.openingOwedMicroUsd
			.add(accountsTotal(rows, [owed]))
			.toString(),
		usageMicroUsd: computeMicroUsd.add(disksMicroUsd).toString(),
		computeMicroUsd: computeMicroUsd.toString(),
		disksMicroUsd: disksMicroUsd.toString(),
		usageByResource: input.usageByResource,
		storageMicroUsd: total(rows, owed, [BillingLedgerSourceType.STORAGE_CHARGE])
			.subtract(tax(rows, owed, [BillingLedgerSourceType.STORAGE_CHARGE]))
			.toString(),
		taxMicroUsd: tax(rows, owed, CHARGE_SOURCE_TYPES).toString(),
		refundsMicroUsd: input.refundsMicroUsd.toString(),
	};
}

export function hostStatement(
	totals: HostStatementTotals
): BillingStatementHostDto {
	return {
		postedMicroUsd: totals.postedMicroUsd.toString(),
		reducedMicroUsd: totals.reducedMicroUsd.toString(),
		withdrawnMicroUsd: totals.withdrawnMicroUsd.toString(),
	};
}

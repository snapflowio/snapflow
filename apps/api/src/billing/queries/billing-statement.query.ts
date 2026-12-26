/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { parseDatabaseTimestamp } from '../../infra/database/utils/database-time.util';
import { EarningsPostingStatus } from '../../settlement/enums/earnings/earnings-posting-status.enum';
import { CustomerRefundStatus } from '../../settlement/enums/refunds/customer-refund-status.enum';
import { HOST_REDUCTIONS_TAKEN_SQL } from '../../settlement/queries/earnings/reductions-taken.query';
import {
	BILLING_LEDGER_CURRENCY,
	BillingLedgerAccountCode,
	BillingLedgerOwnerKind,
	BillingLedgerSide,
	BillingLedgerSourceType,
} from '../constants/billing.constants';
import { RECEIPT_TRANSACTION_HASH_METADATA_KEY } from '../constants/billing-receipt.constants';
import type { BillingResourceUsageDto } from '../dto/billing-resource.dto';
import { COMPUTE_BILLING_LINE_SQL } from '../utils/line-item/billing-line-category.util';
import { resourceUsage } from './billing-resource.query';

export interface StatementTotalRow {
	accountCode: string;
	sourceType: string;
	amountMicroUsd: MicroUsd;
	taxMicroUsd: MicroUsd;
}

export interface StatementEscrowPaymentRow {
	sourceType: string;
	effectiveAt: Date;
	amountMicroUsd: MicroUsd;
	transactionHash: string | null;
}

export interface StatementUsageSplit {
	computeMicroUsd: MicroUsd;
	disksMicroUsd: MicroUsd;
}

export interface HostStatementTotals {
	postedMicroUsd: MicroUsd;
	reducedMicroUsd: MicroUsd;
	withdrawnMicroUsd: MicroUsd;
}

export const ESCROW_MEMO_ACCOUNT_CODES = [
	BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE,
	BillingLedgerAccountCode.ESCROW_CUSTOMER_PENDING,
] as const;

const DEBIT_SIGNED_AMOUNT_SQL =
	'CASE WHEN entry.side = ? THEN entry.amount ELSE -entry.amount END';

const TRANSACTION_TAX_SQL = `COALESCE((
		SELECT SUM(CASE WHEN tax_entry.side = '${BillingLedgerSide.CREDIT}'
			THEN tax_entry.amount ELSE -tax_entry.amount END)
		FROM "billing_ledger_entry" tax_entry
		INNER JOIN "billing_ledger_account" tax_account
			ON tax_account.id = tax_entry."accountId"
		WHERE tax_entry."transactionId" = entry."transactionId"
		  AND tax_account."accountCode" = '${BillingLedgerAccountCode.CONSUMPTION_TAX_PAYABLE}'
	), 0)`;

const CHARGED_BEFORE_TAX_SQL = `${DEBIT_SIGNED_AMOUNT_SQL} - ${TRANSACTION_TAX_SQL}`;

const LEDGER_ENTRIES_SQL = `FROM "billing_ledger_entry" entry
	 INNER JOIN "billing_ledger_account" account ON account.id = entry."accountId"
	 INNER JOIN "billing_ledger_transaction" ledger_transaction
		ON ledger_transaction.id = entry."transactionId"`;

const ORGANIZATION_ACCOUNTS_SQL = `account."ownerKind" = ?
	AND account."ownerReference" = ?
	AND account.currency = ?`;

const PERIOD_SQL = `ledger_transaction."effectiveAt" >= ?
	AND ledger_transaction."effectiveAt" < ?`;

function organizationBindings(organizationId: string): unknown[] {
	return [
		BillingLedgerOwnerKind.ORGANIZATION,
		organizationId,
		BILLING_LEDGER_CURRENCY,
	];
}

function parseAmount(row: { amount: string } | undefined): MicroUsd {
	return row ? MicroUsd.parse(row.amount) : MicroUsd.ZERO;
}

export async function statementTotals(
	manager: EntityManager,
	organizationId: string,
	periodStart: Date,
	periodEnd: Date
): Promise<StatementTotalRow[]> {
	const rows = await manager.execute<
		{ accountCode: string; sourceType: string; amount: string; tax: string }[]
	>(
		`SELECT account."accountCode",
				ledger_transaction."sourceType",
				COALESCE(SUM(${DEBIT_SIGNED_AMOUNT_SQL}), 0) AS amount,
				COALESCE(SUM(${TRANSACTION_TAX_SQL}) FILTER (
					WHERE account."accountCode" = '${BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED}'
				), 0) AS tax
		 ${LEDGER_ENTRIES_SQL}
		 WHERE ${ORGANIZATION_ACCOUNTS_SQL}
		   AND ${PERIOD_SQL}
		 GROUP BY account."accountCode", ledger_transaction."sourceType"`,
		[
			BillingLedgerSide.DEBIT,
			...organizationBindings(organizationId),
			periodStart,
			periodEnd,
		]
	);
	return rows.map((row) => ({
		accountCode: row.accountCode,
		sourceType: row.sourceType,
		amountMicroUsd: MicroUsd.parse(row.amount),
		taxMicroUsd: MicroUsd.parse(row.tax),
	}));
}

export async function ledgerBalanceBefore(
	manager: EntityManager,
	organizationId: string,
	accountCodes: readonly BillingLedgerAccountCode[],
	instant: Date
): Promise<MicroUsd> {
	const [row] = await manager.execute<{ amount: string }[]>(
		`SELECT COALESCE(SUM(${DEBIT_SIGNED_AMOUNT_SQL}), 0) AS amount
		 ${LEDGER_ENTRIES_SQL}
		 WHERE ${ORGANIZATION_ACCOUNTS_SQL}
		   AND account."accountCode" IN (?)
		   AND ledger_transaction."effectiveAt" < ?`,
		[
			BillingLedgerSide.DEBIT,
			...organizationBindings(organizationId),
			[...accountCodes],
			instant,
		]
	);
	return parseAmount(row);
}

export async function statementUsageSplit(
	manager: EntityManager,
	organizationId: string,
	periodStart: Date,
	periodEnd: Date
): Promise<StatementUsageSplit> {
	const [row] = await manager.execute<{ compute: string; disks: string }[]>(
		`SELECT COALESCE(SUM(${CHARGED_BEFORE_TAX_SQL}) FILTER (WHERE ${COMPUTE_BILLING_LINE_SQL}), 0) AS compute,
				COALESCE(SUM(${CHARGED_BEFORE_TAX_SQL}) FILTER (WHERE NOT ${COMPUTE_BILLING_LINE_SQL}), 0) AS disks
		 ${LEDGER_ENTRIES_SQL}
		 INNER JOIN billing_line_item line
			ON line.id = ledger_transaction."sourceReference"::uuid
		 WHERE ${ORGANIZATION_ACCOUNTS_SQL}
		   AND account."accountCode" = ?
		   AND ledger_transaction."sourceType" = ?
		   AND ${PERIOD_SQL}`,
		[
			BillingLedgerSide.DEBIT,
			BillingLedgerSide.DEBIT,
			...organizationBindings(organizationId),
			BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED,
			BillingLedgerSourceType.LINE_USAGE,
			periodStart,
			periodEnd,
		]
	);
	return {
		computeMicroUsd: row ? MicroUsd.parse(row.compute) : MicroUsd.ZERO,
		disksMicroUsd: row ? MicroUsd.parse(row.disks) : MicroUsd.ZERO,
	};
}

export async function statementRefunds(
	manager: EntityManager,
	organizationId: string,
	periodStart: Date,
	periodEnd: Date
): Promise<MicroUsd> {
	const [row] = await manager.execute<{ amount: string }[]>(
		`SELECT COALESCE(SUM(refund."amountMicroUsd" - refund."unbilledMicroUsd"), 0) AS amount
		 FROM customer_refund refund
		 WHERE refund."customerOrganizationId" = ?
		   AND refund.status = ?
		   AND refund."paidAt" >= ?
		   AND refund."paidAt" < ?`,
		[organizationId, CustomerRefundStatus.PAID, periodStart, periodEnd]
	);
	return parseAmount(row);
}

export async function statementEscrowPayments(
	manager: EntityManager,
	organizationId: string,
	periodStart: Date,
	periodEnd: Date
): Promise<StatementEscrowPaymentRow[]> {
	const rows = await manager.execute<
		{
			sourceType: string;
			effectiveAt: string;
			amount: string;
			transactionHash: string | null;
		}[]
	>(
		`SELECT ledger_transaction."sourceType" AS "sourceType",
				ledger_transaction."effectiveAt" AS "effectiveAt",
				SUM(${DEBIT_SIGNED_AMOUNT_SQL}) AS amount,
				ledger_transaction.metadata->>? AS "transactionHash"
		 ${LEDGER_ENTRIES_SQL}
		 WHERE ${ORGANIZATION_ACCOUNTS_SQL}
		   AND account."accountCode" IN (?)
		   AND ledger_transaction."sourceType" IN (?)
		   AND ${PERIOD_SQL}
		 GROUP BY ledger_transaction."sourceType",
				ledger_transaction."effectiveAt",
				"transactionHash"
		 HAVING SUM(${DEBIT_SIGNED_AMOUNT_SQL}) <> 0
		 ORDER BY ledger_transaction."effectiveAt" ASC, "transactionHash" ASC`,
		[
			BillingLedgerSide.DEBIT,
			RECEIPT_TRANSACTION_HASH_METADATA_KEY,
			...organizationBindings(organizationId),
			[...ESCROW_MEMO_ACCOUNT_CODES],
			[
				BillingLedgerSourceType.ESCROW_DEPOSIT,
				BillingLedgerSourceType.ESCROW_WITHDRAWAL,
			],
			periodStart,
			periodEnd,
			BillingLedgerSide.DEBIT,
		]
	);
	return rows.map((row) => ({
		sourceType: row.sourceType,
		effectiveAt: parseDatabaseTimestamp(row.effectiveAt),
		amountMicroUsd: MicroUsd.parse(row.amount),
		transactionHash: row.transactionHash,
	}));
}

export function statementUsageByResource(
	manager: EntityManager,
	organizationId: string,
	periodStart: Date,
	periodEnd: Date
): Promise<BillingResourceUsageDto[]> {
	return resourceUsage(manager, {
		sql: `SELECT ledger_transaction."sourceReference"::uuid AS "lineId",
				SUM(${CHARGED_BEFORE_TAX_SQL}) AS amount
			 ${LEDGER_ENTRIES_SQL}
			 WHERE ${ORGANIZATION_ACCOUNTS_SQL}
			   AND account."accountCode" = ?
			   AND ledger_transaction."sourceType" = ?
			   AND ${PERIOD_SQL}
			 GROUP BY 1`,
		parameters: [
			BillingLedgerSide.DEBIT,
			...organizationBindings(organizationId),
			BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED,
			BillingLedgerSourceType.LINE_USAGE,
			periodStart,
			periodEnd,
		],
	});
}

export async function hostStatementTotals(
	manager: EntityManager,
	hostOrganizationId: string,
	periodStart: Date,
	periodEnd: Date
): Promise<HostStatementTotals> {
	const [row] = await manager.execute<
		{ posted: string; reduced: string; withdrawn: string }[]
	>(
		`SELECT
			(SELECT COALESCE(SUM(item."amountMicroUsd"), 0)
			 FROM earnings_posting_item item
			 INNER JOIN earnings_posting posting ON posting.id = item."postingId"
			 WHERE item."hostOrganizationId" = ?
			   AND posting.status = ?
			   AND posting."postedAt" >= ?
			   AND posting."postedAt" < ?) AS posted,
			(SELECT COALESCE(SUM(taken.amount), 0)
			 FROM (${HOST_REDUCTIONS_TAKEN_SQL}) taken
			 WHERE taken.id = ?) AS reduced,
			(SELECT COALESCE(SUM(withdrawal."amountMicroUsd"), 0)
			 FROM host_withdrawal withdrawal
			 WHERE withdrawal."hostOrganizationId" = ?
			   AND withdrawal."blockTime" >= ?
			   AND withdrawal."blockTime" < ?) AS withdrawn`,
		[
			hostOrganizationId,
			EarningsPostingStatus.CONFIRMED,
			periodStart,
			periodEnd,
			periodStart,
			periodEnd,
			hostOrganizationId,
			hostOrganizationId,
			periodStart,
			periodEnd,
		]
	);
	return {
		postedMicroUsd: row ? MicroUsd.parse(row.posted) : MicroUsd.ZERO,
		reducedMicroUsd: row ? MicroUsd.parse(row.reduced) : MicroUsd.ZERO,
		withdrawnMicroUsd: row ? MicroUsd.parse(row.withdrawn) : MicroUsd.ZERO,
	};
}

export async function firstLedgerActivity(
	manager: EntityManager,
	organizationId: string
): Promise<Date | null> {
	const [row] = await manager.execute<{ first: unknown }[]>(
		`SELECT MIN(ledger_transaction."effectiveAt") AS first
		 ${LEDGER_ENTRIES_SQL}
		 WHERE ${ORGANIZATION_ACCOUNTS_SQL}`,
		organizationBindings(organizationId)
	);
	return row?.first ? parseDatabaseTimestamp(row.first) : null;
}

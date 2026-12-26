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
import {
	BILLING_LEDGER_CURRENCY,
	BILLING_LEDGER_NORMAL_SIDE,
	BILLING_LEDGER_PLATFORM_OWNER,
	BillingLedgerAccountCode,
	BillingLedgerOwnerKind,
	BillingLedgerSide,
} from '../constants/billing.constants';

const DEBIT_BALANCE_SQL =
	'COALESCE(SUM(CASE WHEN entry.side = ? THEN entry.amount ELSE -entry.amount END), 0)';

const CUSTOMER_FUNDS_ACCOUNTS = [
	BillingLedgerAccountCode.ESCROW_CUSTOMER_FREE,
	BillingLedgerAccountCode.ESCROW_CUSTOMER_PENDING,
] as const;

export interface LedgerAccountBalance {
	ownerKind: BillingLedgerOwnerKind;
	accountCode: BillingLedgerAccountCode;
	balance: MicroUsd;
}

function normalBalance(
	accountCode: BillingLedgerAccountCode,
	debitBalance: string
): MicroUsd {
	const balance = MicroUsd.parse(debitBalance);
	return BILLING_LEDGER_NORMAL_SIDE[accountCode] === BillingLedgerSide.DEBIT
		? balance
		: balance.negate();
}

export async function customerCreditBalances(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Map<string, MicroUsd>> {
	const balances = new Map(
		organizationIds.map((organizationId) => [organizationId, MicroUsd.ZERO])
	);
	if (organizationIds.length === 0) return balances;
	const rows = await manager.execute<
		{
			organizationId: string;
			accountCode: BillingLedgerAccountCode;
			balance: string;
		}[]
	>(
		`SELECT account."ownerReference" AS "organizationId", account."accountCode",
				${DEBIT_BALANCE_SQL} AS balance
		 FROM "billing_ledger_entry" entry
		 INNER JOIN "billing_ledger_account" account ON account.id = entry."accountId"
		 WHERE account."ownerKind" = ?
		   AND account."ownerReference" IN (?)
		   AND account."accountCode" IN (?)
		   AND account.currency = ?
		 GROUP BY account."ownerReference", account."accountCode"`,
		[
			BillingLedgerSide.DEBIT,
			BillingLedgerOwnerKind.ORGANIZATION,
			organizationIds,
			[
				...CUSTOMER_FUNDS_ACCOUNTS,
				BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED,
			],
			BILLING_LEDGER_CURRENCY,
		]
	);
	for (const row of rows) {
		const amount = normalBalance(row.accountCode, row.balance);
		const credit = balances.get(row.organizationId) ?? MicroUsd.ZERO;
		balances.set(
			row.organizationId,
			row.accountCode === BillingLedgerAccountCode.RECEIVABLE_UNCOLLECTED
				? credit.subtract(amount)
				: credit.add(amount)
		);
	}
	return balances;
}

export async function platformLedgerBalance(
	manager: EntityManager,
	accountCode: BillingLedgerAccountCode
): Promise<MicroUsd> {
	const [row] = await manager.execute<{ balance: string }[]>(
		`SELECT ${DEBIT_BALANCE_SQL} AS balance
		 FROM "billing_ledger_entry" entry
		 INNER JOIN "billing_ledger_account" account ON account.id = entry."accountId"
		 WHERE account."ownerKind" = ?
		   AND account."ownerReference" = ?
		   AND account."accountCode" = ?
		   AND account.currency = ?`,
		[
			BillingLedgerSide.DEBIT,
			BillingLedgerOwnerKind.PLATFORM,
			BILLING_LEDGER_PLATFORM_OWNER,
			accountCode,
			BILLING_LEDGER_CURRENCY,
		]
	);
	return normalBalance(accountCode, row?.balance ?? '0');
}

export async function openConsumptionTaxMicroUsd(
	manager: EntityManager
): Promise<bigint> {
	const balance = await platformLedgerBalance(
		manager,
		BillingLedgerAccountCode.CONSUMPTION_TAX_PAYABLE
	);
	return balance.isPositive() ? balance.toBigInt() : 0n;
}

export async function onChainLedgerBalances(
	manager: EntityManager,
	accountCodes: readonly BillingLedgerAccountCode[],
	throughBlock: bigint
): Promise<LedgerAccountBalance[]> {
	if (accountCodes.length === 0) return [];
	const rows = await manager.execute<
		{
			ownerKind: BillingLedgerOwnerKind;
			accountCode: BillingLedgerAccountCode;
			balance: string;
		}[]
	>(
		`SELECT account."ownerKind", account."accountCode",
				${DEBIT_BALANCE_SQL} AS balance
		 FROM "billing_ledger_entry" entry
		 INNER JOIN "billing_ledger_account" account ON account.id = entry."accountId"
		 INNER JOIN "billing_ledger_transaction" posting ON posting.id = entry."transactionId"
		 WHERE account."accountCode" IN (?)
		   AND account.currency = ?
		   AND posting.metadata->>'blockNumber' IS NOT NULL
		   AND (posting.metadata->>'blockNumber')::bigint <= ?
		 GROUP BY account."ownerKind", account."accountCode"`,
		[
			BillingLedgerSide.DEBIT,
			accountCodes,
			BILLING_LEDGER_CURRENCY,
			throughBlock.toString(),
		]
	);
	return rows.map((row) => ({
		ownerKind: row.ownerKind,
		accountCode: row.accountCode,
		balance: normalBalance(row.accountCode, row.balance),
	}));
}

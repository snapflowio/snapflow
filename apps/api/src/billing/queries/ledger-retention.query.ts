/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import {
	type BillingLedgerAccountCode,
	BillingLedgerOwnerKind,
	BillingLedgerSide,
	BillingLedgerSourceType,
} from '../constants/billing.constants';
import { BILLING_LEDGER_RETENTION_SETTING } from '../entities/billing-ledger.triggers';

export interface RemovedLedgerBalance {
	ownerKind: BillingLedgerOwnerKind;
	ownerReference: string;
	accountCode: BillingLedgerAccountCode;
	onChain: boolean;
	blockNumber: string | null;
	debitBalance: string;
}

export async function lockExpiredLedgerTransactionIds(
	manager: EntityManager,
	cutoff: Date,
	limit: number
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT posting.id
		 FROM billing_ledger_transaction posting
		 WHERE posting."createdAt" < ?
		   AND posting."sourceType" <> ?
		   AND NOT EXISTS (
			SELECT 1 FROM billing_ledger_entry sibling
			INNER JOIN billing_ledger_account account ON account.id = sibling."accountId"
			WHERE sibling."transactionId" = posting.id
			  AND account."ownerKind" = ?
			  AND NOT EXISTS (
				SELECT 1 FROM organization
				WHERE organization.id::text = account."ownerReference"
				  AND organization."deletedAt" < ?
			  )
		   )
		 ORDER BY posting."createdAt", posting.id
		 LIMIT ?
		 FOR UPDATE OF posting SKIP LOCKED`,
		[
			cutoff,
			BillingLedgerSourceType.BALANCE_BROUGHT_FORWARD,
			BillingLedgerOwnerKind.ORGANIZATION,
			cutoff,
			limit,
		]
	);
	return rows.map(({ id }) => id);
}

export async function lockBroughtForwardTransactionIds(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT posting.id
		 FROM billing_ledger_transaction posting
		 WHERE posting."sourceType" = ?
		 ORDER BY posting.id
		 FOR UPDATE OF posting`,
		[BillingLedgerSourceType.BALANCE_BROUGHT_FORWARD]
	);
	return rows.map(({ id }) => id);
}

export function removedLedgerBalances(
	manager: EntityManager,
	transactionIds: readonly string[]
): Promise<RemovedLedgerBalance[]> {
	return manager.execute<RemovedLedgerBalance[]>(
		`SELECT account."ownerKind", account."ownerReference", account."accountCode",
			(posting.metadata->>'blockNumber') IS NOT NULL AS "onChain",
			MAX((posting.metadata->>'blockNumber')::bigint)::text AS "blockNumber",
			SUM(CASE WHEN entry.side = ? THEN entry.amount ELSE -entry.amount END)::text AS "debitBalance"
		 FROM billing_ledger_entry entry
		 INNER JOIN billing_ledger_account account ON account.id = entry."accountId"
		 INNER JOIN billing_ledger_transaction posting ON posting.id = entry."transactionId"
		 WHERE entry."transactionId" IN (?)
		 GROUP BY account."ownerKind", account."ownerReference", account."accountCode",
			(posting.metadata->>'blockNumber') IS NOT NULL
		 ORDER BY account."ownerKind", account."ownerReference", account."accountCode"`,
		[BillingLedgerSide.DEBIT, [...transactionIds]]
	);
}

export async function deleteLedgerTransactions(
	manager: EntityManager,
	transactionIds: readonly string[]
): Promise<void> {
	await manager.execute('SELECT set_config(?, ?, true)', [
		BILLING_LEDGER_RETENTION_SETTING.name,
		BILLING_LEDGER_RETENTION_SETTING.value,
	]);
	await manager.execute(
		'DELETE FROM billing_ledger_entry WHERE "transactionId" IN (?)',
		[[...transactionIds]],
		'run'
	);
	await manager.execute(
		'DELETE FROM billing_ledger_transaction WHERE id IN (?)',
		[[...transactionIds]],
		'run'
	);
}

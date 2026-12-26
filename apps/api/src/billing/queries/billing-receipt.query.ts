/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { BillingEvidenceStatus } from '../constants/billing.constants';
import { RECEIPT_ISSUE_LOCK_KEY } from '../constants/billing-receipt.constants';

export async function lockReceiptIssuing(
	manager: EntityManager
): Promise<void> {
	await manager.execute('SELECT pg_advisory_xact_lock(?)', [
		RECEIPT_ISSUE_LOCK_KEY.toString(),
	]);
}

export async function nextReceiptSequence(
	manager: EntityManager
): Promise<number> {
	const [row] = await manager.execute<{ next: number }[]>(
		'SELECT COALESCE(MAX(sequence), 0) + 1 AS next FROM "billing_receipt"'
	);
	if (!row) throw new Error('The receipt sequence query returned no row');
	return Number(row.next);
}

export async function receiptMonthSettling(
	manager: EntityManager,
	organizationId: string,
	periodEnd: Date
): Promise<boolean> {
	const [row] = await manager.execute<{ settling: boolean }[]>(
		`SELECT EXISTS (
				SELECT 1 FROM billing_line_item line
				WHERE line."customerOrganizationId" = ?
				  AND line."evidenceStatus" = ?
				  AND line."periodStart" < ?
			) OR EXISTS (
				SELECT 1 FROM volume_usage_period period
				WHERE period."customerOrganizationId" = ?
				  AND period."endAt" IS NULL
				  AND period."startAt" < ?
			) OR EXISTS (
				SELECT 1 FROM workload_usage_periods period
				WHERE period."customerOrganizationId" = ?
				  AND period."endAt" IS NULL
				  AND period."startAt" < ?
			) OR EXISTS (
				SELECT 1 FROM settlement_event event
				WHERE event."customerOrganizationId" = ?
				  AND event."processedAt" IS NULL
				  AND event."blockTimestamp" < ?
			) AS settling`,
		[
			organizationId,
			BillingEvidenceStatus.PENDING,
			periodEnd,
			organizationId,
			periodEnd,
			organizationId,
			periodEnd,
			organizationId,
			periodEnd,
		]
	);
	if (!row) throw new Error('The receipt settling query returned no row');
	return row.settling;
}

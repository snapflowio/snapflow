/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Hash } from 'viem';
import { ENFORCED_STATE_SEPARATOR } from '../../constants/sanctions-enforcement.constants';
import { OPEN_SANCTIONS_CASE_STATUSES } from '../../entities/sanctions/sanctions-case.entity';
import { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import { BlockedPropertyBatchKind } from '../../enums/sanctions/blocked-property-batch-kind.enum';
import {
	CHARGE_IS_POSTABLE_SQL,
	CHARGE_POSTABLE_SQL,
} from '../channels/charge-amounts.query';

const CASE_STATE_SQL = `sanctions_case.status || '${ENFORCED_STATE_SEPARATOR}' || sanctions_case.strength`;

const HOLDS_UNRELEASED_PROPERTY_SQL = `(sanctions_case."blockedPropertyMicroUsd" > 0
		OR EXISTS (
			SELECT 1 FROM earnings_reduction reduction
			WHERE reduction."sanctionsCaseId" = sanctions_case.id
			  AND reduction.reason = ?
			  AND (reduction."settledAt" IS NULL OR reduction."reducedMicroUsd" > 0)
		))
	AND NOT EXISTS (
		SELECT 1 FROM blocked_property_batch batch
		WHERE batch."caseId" = sanctions_case.id
		  AND batch.kind = ?
		  AND batch."executedAt" IS NOT NULL
	)`;

export async function organizationsDueForEnforcement(
	manager: EntityManager
): Promise<string[]> {
	const rows = await manager.execute<{ organizationId: string }[]>(
		`SELECT DISTINCT sanctions_case."organizationId"
		 FROM sanctions_case
		 WHERE sanctions_case."organizationId" IS NOT NULL
		   AND (sanctions_case.status IN (?)
		     OR sanctions_case."enforcedState" IS DISTINCT FROM ${CASE_STATE_SQL}
		     OR (${HOLDS_UNRELEASED_PROPERTY_SQL}))
		 ORDER BY sanctions_case."organizationId"`,
		[
			[...OPEN_SANCTIONS_CASE_STATUSES],
			EarningsReductionReason.SANCTIONS_BLOCK,
			BlockedPropertyBatchKind.RELEASE,
		]
	);
	return rows.map(({ organizationId }) => organizationId);
}

export async function dropUnconfirmedTransferBatches(
	manager: EntityManager,
	organizationId: string
): Promise<string[]> {
	const rows = await manager.execute<{ id: string }[]>(
		`DELETE FROM blocked_property_batch batch
		 USING sanctions_case
		 WHERE sanctions_case.id = batch."caseId"
		   AND sanctions_case."organizationId" = ?
		   AND batch.kind = ? AND batch."executedAt" IS NULL
		   AND batch."unpostedMicroUsd" > 0
		 RETURNING batch.id`,
		[organizationId, BlockedPropertyBatchKind.TRANSFER]
	);
	return rows.map(({ id }) => id);
}

export async function blockedEarningsMicroUsd(
	manager: EntityManager,
	caseId: string
): Promise<bigint> {
	const [row] = await manager.execute<{ amount: string }[]>(
		`SELECT COALESCE(SUM(reduction."reducedMicroUsd"), 0)::text AS amount
		 FROM earnings_reduction reduction
		 WHERE reduction."sanctionsCaseId" = ? AND reduction.reason = ?
		   AND reduction."settledAt" IS NOT NULL`,
		[caseId, EarningsReductionReason.SANCTIONS_BLOCK]
	);
	return BigInt(row?.amount ?? '0');
}

export async function unsettledBlockReductions(
	manager: EntityManager,
	caseId: string
): Promise<number> {
	const [row] = await manager.execute<{ pending: number }[]>(
		`SELECT COUNT(*)::int AS pending
		 FROM earnings_reduction reduction
		 WHERE reduction."sanctionsCaseId" = ? AND reduction.reason = ?
		   AND reduction."settledAt" IS NULL`,
		[caseId, EarningsReductionReason.SANCTIONS_BLOCK]
	);
	return row?.pending ?? 0;
}

export async function blockReductionTransactionHashes(
	manager: EntityManager,
	caseId: string
): Promise<Hash[]> {
	const rows = await manager.execute<{ transactionHash: Hash }[]>(
		`SELECT sent."transactionHash"
		 FROM earnings_reduction reduction
		 JOIN settlement_transaction sent ON sent.id = reduction."transactionId"
		 WHERE reduction."sanctionsCaseId" = ? AND reduction.reason = ?
		   AND reduction."reducedMicroUsd" > 0
		 ORDER BY reduction."createdAt", reduction.id`,
		[caseId, EarningsReductionReason.SANCTIONS_BLOCK]
	);
	return rows.map(({ transactionHash }) => transactionHash);
}

export async function casesHoldingBlockReductions(
	manager: EntityManager,
	caseIds: readonly string[]
): Promise<Set<string>> {
	if (caseIds.length === 0) return new Set();
	const rows = await manager.execute<{ sanctionsCaseId: string }[]>(
		`SELECT DISTINCT reduction."sanctionsCaseId"
		 FROM earnings_reduction reduction
		 WHERE reduction."sanctionsCaseId" IN (?) AND reduction.reason = ?
		   AND (reduction."settledAt" IS NULL OR reduction."reducedMicroUsd" > 0)`,
		[[...caseIds], EarningsReductionReason.SANCTIONS_BLOCK]
	);
	return new Set(rows.map(({ sanctionsCaseId }) => sanctionsCaseId));
}

export async function organizationPostableMicroUsd(
	manager: EntityManager,
	organizationId: string
): Promise<bigint> {
	const [row] = await manager.execute<{ amount: string }[]>(
		`SELECT COALESCE(SUM(${CHARGE_POSTABLE_SQL}), 0)::text AS amount
		 FROM payment_channel_charge charge
		 WHERE charge."hostOrganizationId" = ? AND ${CHARGE_IS_POSTABLE_SQL}`,
		[organizationId]
	);
	return BigInt(row?.amount ?? '0');
}

export async function organizationBlockedMicroUsd(
	manager: EntityManager,
	organizationId: string
): Promise<string> {
	const [row] = await manager.execute<{ amount: string }[]>(
		`SELECT COALESCE(SUM(sanctions_case."blockedPropertyMicroUsd"), 0)::text AS amount
		 FROM sanctions_case
		 WHERE sanctions_case."organizationId" = ?`,
		[organizationId]
	);
	return row?.amount ?? '0';
}

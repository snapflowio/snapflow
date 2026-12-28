/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Address } from 'viem';
import type { TimestampIdCursor } from '../../../common/utils/pagination/timestamp-id-cursor.util';
import type { EarningsReductionReason } from '../../enums/earnings/earnings-reduction-reason.enum';
import { EarningsReductionStatus } from '../../enums/earnings/earnings-reduction-status.enum';

export interface AdminEarningsReductionRow {
	id: string;
	hostOrganizationId: string;
	hostOrganizationName: string;
	hostAddress: Address | null;
	machineId: string | null;
	machineName: string | null;
	reason: EarningsReductionReason;
	status: EarningsReductionStatus;
	lockedMicroUsd: string | null;
	reducedMicroUsd: string | null;
	offsetMicroUsd: string;
	sanctionsCaseId: string | null;
	customerRefundId: string | null;
	createdByUserId: string | null;
	createdByEmail: string | null;
	createdAt: string | Date;
	settledAt: string | Date | null;
}

export interface AdminEarningsReductionFilter {
	cursor: TimestampIdCursor | null;
	statuses?: readonly EarningsReductionStatus[];
	reasons?: readonly EarningsReductionReason[];
	search?: { pattern: string; exact: string };
}

interface Predicate {
	sql: string;
	parameters: readonly unknown[];
}

const STATUS_SQL = `CASE
	WHEN entry."lockedMicroUsd" IS NULL THEN ?
	WHEN entry."settledAt" IS NULL THEN ?
	ELSE ?
END`;
const STATUS_PARAMETERS = [
	EarningsReductionStatus.CARRIED_OVER,
	EarningsReductionStatus.QUEUED,
	EarningsReductionStatus.SETTLED,
] as const;

const SEARCH_SQL = `(organization.name ILIKE ?
	OR machine.name ILIKE ?
	OR creator.email ILIKE ?
	OR entry.id::text = ?
	OR entry."hostOrganizationId"::text = ?
	OR lower(entry."hostAddress") = ?
	OR host_key."machineId"::text = ?
	OR entry."sanctionsCaseId"::text = ?
	OR entry."customerRefundId"::text = ?)`;
const SEARCH_EXACT_COLUMNS = 6;

function predicates({
	cursor,
	statuses,
	reasons,
	search,
}: AdminEarningsReductionFilter): Predicate[] {
	return [
		cursor && {
			sql: '(entry."createdAt" < ? OR (entry."createdAt" = ? AND entry.id < ?))',
			parameters: [cursor.timestamp, cursor.timestamp, cursor.id],
		},
		statuses && {
			sql: `(${STATUS_SQL}) IN (?)`,
			parameters: [...STATUS_PARAMETERS, [...statuses]],
		},
		reasons && { sql: 'entry.reason IN (?)', parameters: [[...reasons]] },
		search && {
			sql: SEARCH_SQL,
			parameters: [
				search.pattern,
				search.pattern,
				search.pattern,
				...Array.from({ length: SEARCH_EXACT_COLUMNS }, () =>
					search.exact.toLowerCase()
				),
			],
		},
	].filter((predicate) => predicate !== null && predicate !== undefined);
}

export function adminEarningsReductions(
	manager: EntityManager,
	filter: AdminEarningsReductionFilter,
	limit: number
): Promise<AdminEarningsReductionRow[]> {
	const where = predicates(filter);
	return manager.execute<AdminEarningsReductionRow[]>(
		`SELECT entry.id,
			entry."hostOrganizationId",
			organization.name AS "hostOrganizationName",
			entry."hostAddress",
			host_key."machineId",
			machine.name AS "machineName",
			entry.reason,
			${STATUS_SQL} AS status,
			entry."lockedMicroUsd",
			entry."reducedMicroUsd",
			entry."offsetMicroUsd",
			entry."sanctionsCaseId",
			entry."customerRefundId",
			entry."createdByUserId",
			creator.email AS "createdByEmail",
			entry."createdAt",
			entry."settledAt"
		 FROM (
			SELECT reduction.id,
				reduction."hostOrganizationId",
				reduction."hostAddress",
				reduction.reason,
				reduction."amountMicroUsd"::text AS "lockedMicroUsd",
				reduction."reducedMicroUsd"::text AS "reducedMicroUsd",
				COALESCE((
					SELECT SUM(carried."amountMicroUsd")
					FROM host_offset carried
					WHERE carried."hostOrganizationId" = reduction."hostOrganizationId"
					  AND carried."earningsReductionId" = reduction.id
				), 0)::text AS "offsetMicroUsd",
				reduction."sanctionsCaseId",
				reduction."customerRefundId",
				reduction."createdByUserId",
				reduction."createdAt",
				reduction."settledAt"
			FROM earnings_reduction reduction
			UNION ALL
			SELECT carried.id,
				carried."hostOrganizationId",
				NULL,
				carried.reason,
				NULL,
				NULL,
				carried."amountMicroUsd"::text,
				carried."sanctionsCaseId",
				carried."customerRefundId",
				carried."createdByUserId",
				carried."createdAt",
				NULL
			FROM host_offset carried
			WHERE carried."earningsReductionId" IS NULL
		 ) entry
		 JOIN organization ON organization.id = entry."hostOrganizationId"
		 LEFT JOIN machine_host_key host_key ON host_key.address = entry."hostAddress"
		 LEFT JOIN machine ON machine.id = host_key."machineId"
		 LEFT JOIN "user" creator ON creator.id = entry."createdByUserId"
		 ${where.length > 0 ? `WHERE ${where.map(({ sql }) => sql).join(' AND ')}` : ''}
		 ORDER BY entry."createdAt" DESC, entry.id DESC
		 LIMIT ?`,
		[
			...STATUS_PARAMETERS,
			...where.flatMap(({ parameters }) => parameters),
			limit,
		]
	);
}

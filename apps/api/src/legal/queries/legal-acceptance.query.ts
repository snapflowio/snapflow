/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { EntityManager } from '@mikro-orm/postgresql';
import { LegalAcceptance } from '../entities/legal-acceptance.entity';
import type { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';

const LATEST_USER_ACCEPTANCE_SQL = `SELECT version, "acceptedAt" AS accepted_at FROM legal_acceptance
	WHERE "userId" = ? AND kind = ?
	ORDER BY version DESC, "acceptedAt" DESC, id DESC
	LIMIT 1`;

const LATEST_ORGANIZATION_ACCEPTANCE_SQL = `SELECT version, "acceptedAt" AS accepted_at FROM legal_acceptance
	WHERE "organizationId" = ? AND kind = ?
	ORDER BY version DESC, "acceptedAt" DESC, id DESC
	LIMIT 1`;

interface LatestAcceptanceRow {
	version: string;
	accepted_at: string;
}

export interface LatestLegalAcceptance {
	readonly version: string;
	readonly acceptedAt: Date;
}

async function latestAcceptance(
	manager: EntityManager,
	sql: string,
	subjectId: string,
	kind: LegalAcceptanceKind
): Promise<LatestLegalAcceptance | null> {
	const [row] = await manager.execute<LatestAcceptanceRow[]>(sql, [
		subjectId,
		kind,
	]);
	return row
		? { version: row.version, acceptedAt: new Date(row.accepted_at) }
		: null;
}

export function latestUserAcceptance(
	manager: EntityManager,
	userId: string,
	kind: LegalAcceptanceKind
): Promise<LatestLegalAcceptance | null> {
	return latestAcceptance(manager, LATEST_USER_ACCEPTANCE_SQL, userId, kind);
}

export function latestOrganizationAcceptance(
	manager: EntityManager,
	organizationId: string,
	kind: LegalAcceptanceKind
): Promise<LatestLegalAcceptance | null> {
	return latestAcceptance(
		manager,
		LATEST_ORGANIZATION_ACCEPTANCE_SQL,
		organizationId,
		kind
	);
}

export type AcceptanceRecord = Pick<
	LegalAcceptance,
	| 'userId'
	| 'organizationId'
	| 'kind'
	| 'version'
	| 'textSha256'
	| 'ipAddress'
	| 'userAgent'
	| 'method'
>;

export interface RecordedAcceptance {
	readonly acceptance: LegalAcceptance;
	readonly created: boolean;
}

export function acceptanceOfRequest(
	manager: EntityManager,
	requestKey: string
): Promise<LegalAcceptance | null> {
	return manager.findOne(
		LegalAcceptance,
		{ requestKey },
		{ disableIdentityMap: true }
	);
}

export async function recordAcceptanceOnce(
	manager: EntityManager,
	requestKey: string,
	record: AcceptanceRecord
): Promise<RecordedAcceptance> {
	const id = randomUUID();
	await manager
		.createQueryBuilder(LegalAcceptance)
		.insert({ ...record, id, requestKey })
		.onConflict(['requestKey'])
		.ignore()
		.execute('run');
	const acceptance = await manager.findOneOrFail(
		LegalAcceptance,
		{ requestKey },
		{ disableIdentityMap: true }
	);
	return { acceptance, created: acceptance.id === id };
}

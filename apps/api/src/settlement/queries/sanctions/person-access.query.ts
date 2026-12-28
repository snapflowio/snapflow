/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { SANCTIONS_REGION_REPEAT } from '../../constants/sanctions.constants';
import { OPEN_SANCTIONS_CASE_STATUSES } from '../../entities/sanctions/sanctions-case.entity';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';

const STOPPING_CASE_SQL = `sanctions_case.status IN (?)
	AND (sanctions_case.strength = ? OR sanctions_case.status <> ?)`;

export async function personAccessSuspended(
	manager: EntityManager,
	userId: string
): Promise<boolean> {
	return (await suspendedPersonIds(manager, [userId])).has(userId);
}

export async function suspendedPersonIds(
	manager: EntityManager,
	userIds: readonly string[]
): Promise<Set<string>> {
	if (userIds.length === 0) return new Set();
	const stopping = [
		[...OPEN_SANCTIONS_CASE_STATUSES],
		SanctionsCaseStrength.STRONG,
		SanctionsCaseStatus.PENDING_REVIEW,
	];
	const rows = await manager.execute<{ userId: string }[]>(
		`SELECT DISTINCT subject.reference AS "userId"
		 FROM sanctions_subject subject
		 JOIN sanctions_case
		   ON sanctions_case."subjectType" = subject.kind
		  AND sanctions_case."subjectId" = subject.id::text
		 WHERE subject.kind = ? AND subject.reference IN (?)
		   AND subject."organizationId" IS NULL
		   AND ${STOPPING_CASE_SQL}
		 UNION
		 SELECT sanctions_case."subjectId" AS "userId"
		 FROM sanctions_case
		 WHERE sanctions_case."subjectType" = ?
		   AND sanctions_case."subjectId" IN (?)
		   AND ${STOPPING_CASE_SQL}`,
		[
			SanctionsSubjectKind.USER,
			[...userIds],
			...stopping,
			SANCTIONS_REGION_REPEAT.SUBJECT_REFERENCE,
			[...userIds],
			...stopping,
		]
	);
	return new Set(rows.map(({ userId }) => userId));
}

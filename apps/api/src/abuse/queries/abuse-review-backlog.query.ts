/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseCaseStatus } from '../enums/abuse-case-status.enum';

const OPEN_APPEALS_SQL = `SELECT count(*)::integer AS count
	FROM abuse_appeal appeal
	JOIN abuse_case ON abuse_case.id = appeal."abuseCaseId"
	WHERE appeal."decidedAt" IS NULL
	  AND abuse_case.status <> ?`;

export function pendingSuspensionProposals(
	manager: EntityManager
): Promise<number> {
	return manager.count(AbuseCase, {
		status: AbuseCaseStatus.SUSPENSION_PROPOSED,
	});
}

export async function openAppeals(manager: EntityManager): Promise<number> {
	const [row] = await manager.execute<{ count: number }[]>(OPEN_APPEALS_SQL, [
		AbuseCaseStatus.RESOLVED,
	]);
	return row?.count ?? 0;
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SanctionsAppeal } from '../../entities/sanctions/sanctions-appeal.entity';
import type { SanctionsAppealDecision } from '../../enums/sanctions/sanctions-appeal-decision.enum';

export async function decideOpenAppeals(
	manager: EntityManager,
	caseId: string,
	decision: SanctionsAppealDecision,
	userId: string
): Promise<number> {
	return manager.nativeUpdate(
		SanctionsAppeal,
		{ caseId, decision: null },
		{
			decision,
			decidedByUserId: userId,
			decidedAt: await databaseNow(manager),
		}
	);
}

export async function latestAppeals(
	manager: EntityManager,
	caseIds: readonly string[]
): Promise<Map<string, SanctionsAppeal>> {
	if (caseIds.length === 0) return new Map();
	const appeals = await manager.find(
		SanctionsAppeal,
		{ caseId: { $in: [...caseIds] } },
		{ orderBy: { submittedAt: 'asc', id: 'asc' } }
	);
	return new Map(appeals.map((appeal) => [appeal.caseId, appeal]));
}

export async function casesWithOpenAppeal(
	manager: EntityManager
): Promise<string[]> {
	const appeals = await manager.find(
		SanctionsAppeal,
		{ decision: null },
		{ fields: ['caseId'] }
	);
	return [...new Set(appeals.map(({ caseId }) => caseId))];
}

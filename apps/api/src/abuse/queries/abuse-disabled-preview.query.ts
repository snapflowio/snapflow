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

export async function abuseDisabledSandboxes(
	manager: EntityManager,
	sandboxIds: readonly string[]
): Promise<Map<string, string>> {
	if (sandboxIds.length === 0) return new Map();
	const cases = await manager.find(
		AbuseCase,
		{
			sandboxId: { $in: [...new Set(sandboxIds)] },
			status: { $ne: AbuseCaseStatus.RESOLVED },
			previewDisabledAt: { $ne: null },
		},
		{ fields: ['id', 'sandboxId'] }
	);
	return new Map(cases.map((abuseCase) => [abuseCase.sandboxId, abuseCase.id]));
}

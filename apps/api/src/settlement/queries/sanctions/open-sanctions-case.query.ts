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
	OPEN_SANCTIONS_CASE_STATUSES,
	SanctionsCase,
} from '../../entities/sanctions/sanctions-case.entity';

export async function organizationsWithOpenSanctionsCase(
	manager: EntityManager,
	organizationIds: readonly string[]
): Promise<Set<string>> {
	if (organizationIds.length === 0) return new Set();
	const cases = await manager.find(
		SanctionsCase,
		{
			organizationId: { $in: [...organizationIds] },
			status: { $in: [...OPEN_SANCTIONS_CASE_STATUSES] },
		},
		{ fields: ['organizationId'] }
	);
	return new Set(cases.flatMap(({ organizationId }) => organizationId ?? []));
}

export async function hasOpenSanctionsCase(
	manager: EntityManager,
	organizationId: string
): Promise<boolean> {
	const open = await organizationsWithOpenSanctionsCase(manager, [
		organizationId,
	]);
	return open.has(organizationId);
}

export async function openCaseIdFor(
	manager: EntityManager,
	organizationId: string
): Promise<string | null> {
	const open = await manager.findOne(
		SanctionsCase,
		{
			organizationId,
			status: { $in: [...OPEN_SANCTIONS_CASE_STATUSES] },
		},
		{ fields: ['id'], orderBy: { openedAt: 'desc' } }
	);
	return open?.id ?? null;
}

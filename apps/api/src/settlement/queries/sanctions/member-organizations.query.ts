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
	ORGANIZATION_ROLE,
	parseOrganizationRoles,
} from '@snapflow/organization-access';
import { Member } from '../../../organization/entities/member.entity';

export function holdsOwnerRole(roles: readonly string[]): boolean {
	return roles.includes(ORGANIZATION_ROLE.OWNER);
}

export async function ownedOrganizationIds(
	manager: EntityManager,
	userId: string
): Promise<string[]> {
	const members = await manager.find(
		Member,
		{ userId },
		{ fields: ['organizationId', 'role'], orderBy: { organizationId: 'asc' } }
	);
	return members
		.filter(({ role }) => holdsOwnerRole(parseOrganizationRoles(role)))
		.map(({ organizationId }) => organizationId);
}

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import {
	isOrganizationBaseRole,
	ORGANIZATION_CUSTOM_ROLE_LIMIT,
	ORGANIZATION_ROLES,
} from '@snapflow/organization-access';
import * as z from 'zod';
import { ORGANIZATION_ROLE_KIND } from '../../organization/constants/organization.constants';
import type {
	OrganizationRoleDto,
	OrganizationRoleListDto,
} from '../../organization/dto/organization-role.dto';
import { OrganizationRole } from '../../organization/entities/organization-role.entity';

const storedPermissionSchema = z.record(z.string(), z.array(z.string()));

function storedPermissions(permission: string): Record<string, string[]> {
	return storedPermissionSchema.parse(JSON.parse(permission));
}

function staticRoles(): OrganizationRoleDto[] {
	return Object.entries(ORGANIZATION_ROLES).map(([name, role]) => ({
		name,
		kind: isOrganizationBaseRole(name)
			? ORGANIZATION_ROLE_KIND.BASE
			: ORGANIZATION_ROLE_KIND.PRESET,
		description: null,
		permissions: Object.fromEntries(
			Object.entries(role.statements).map(([resource, actions]) => [
				resource,
				[...actions],
			])
		),
	}));
}

@Injectable()
export class OrganizationRoleDirectoryService {
	constructor(private readonly entityManager: EntityManager) {}

	async list(organizationId: string): Promise<OrganizationRoleListDto> {
		const custom = await this.entityManager.fork().find(
			OrganizationRole,
			{ organizationId },
			{
				orderBy: { role: QueryOrder.ASC },
				limit: ORGANIZATION_CUSTOM_ROLE_LIMIT,
			}
		);
		return {
			items: [
				...staticRoles(),
				...custom.map((role) => ({
					name: role.role,
					kind: ORGANIZATION_ROLE_KIND.CUSTOM,
					description: role.description,
					permissions: storedPermissions(role.permission),
				})),
			],
		};
	}
}

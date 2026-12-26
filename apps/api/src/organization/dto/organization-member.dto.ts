/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { parseOrganizationRoles } from '@snapflow/organization-access';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import type { OrganizationMemberRow } from '../queries/organization-member.query';
import { memberRoles } from './fields/member-roles.field';

export const organizationMemberSchema = contract(
	'OrganizationMember',
	z.object({
		id: z.uuid(),
		userId: z.uuid(),
		name: z.string(),
		email: z.string(),
		image: z.string().nullable(),
		roles: z.array(z.string()).meta({
			description: 'The base role (owner, admin or member) and any other roles',
		}),
		createdAt: z.iso.datetime().meta({ description: 'When the member joined' }),
	})
);

export type OrganizationMemberDto = z.input<typeof organizationMemberSchema>;

export function toOrganizationMemberDto(
	row: OrganizationMemberRow
): OrganizationMemberDto {
	return {
		id: row.id,
		userId: row.userId,
		name: row.name,
		email: row.email,
		image: row.image,
		roles: parseOrganizationRoles(row.role),
		createdAt: row.createdAt.toISOString(),
	};
}

export const organizationMemberListSchema = contract(
	'OrganizationMemberList',
	z.object({ items: z.array(organizationMemberSchema) })
);

export type OrganizationMemberListDto = z.input<
	typeof organizationMemberListSchema
>;

export const updateOrganizationMemberRolesSchema = contract(
	'UpdateOrganizationMemberRoles',
	z.strictObject({ roles: memberRoles })
);

export type UpdateOrganizationMemberRolesDto = z.output<
	typeof updateOrganizationMemberRolesSchema
>;

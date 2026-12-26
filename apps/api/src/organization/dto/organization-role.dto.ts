/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { ORGANIZATION_ROLE_KIND } from '../constants/organization.constants';

export const organizationRoleSchema = contract(
	'OrganizationRole',
	z.object({
		name: z.string(),
		kind: z.enum(ORGANIZATION_ROLE_KIND).meta({
			description:
				'base for owner, admin and member (a member holds exactly one), preset for built-in add-on roles, custom for roles the organization defined',
		}),
		description: z.string().nullable(),
		permissions: z
			.record(z.string(), z.array(z.string()))
			.meta({ description: 'Actions the role grants, by resource' }),
	})
);

export type OrganizationRoleDto = z.input<typeof organizationRoleSchema>;

export const organizationRoleListSchema = contract(
	'OrganizationRoleList',
	z.object({ items: z.array(organizationRoleSchema) })
);

export type OrganizationRoleListDto = z.input<
	typeof organizationRoleListSchema
>;

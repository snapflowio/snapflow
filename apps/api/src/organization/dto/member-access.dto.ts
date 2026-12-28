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
import {
	MEMBER_ACCESS_PROJECT_LIMIT,
	MEMBER_ACCESS_RESOURCE_LIMIT,
} from '../constants/organization.constants';
import type { MemberAccess } from '../entities/member-access.entity';

const resourceIds = (description: string) =>
	z
		.array(z.uuid())
		.max(MEMBER_ACCESS_RESOURCE_LIMIT)
		.nullable()
		.meta({ description });

const projectAccessShape = {
	projectId: z.uuid(),
	environmentIds: resourceIds(
		'Environments of the project the member can access; null for every environment'
	),
	serviceIds: resourceIds(
		'Services of the project the member can access; null for every service of the accessible environments'
	),
};

export const memberProjectAccessSchema = contract(
	'MemberProjectAccess',
	z.object(projectAccessShape)
);

export type MemberProjectAccessDto = z.input<typeof memberProjectAccessSchema>;

export const memberAccessSchema = contract(
	'MemberAccess',
	z.object({
		memberId: z.string(),
		unrestricted: z.boolean().meta({
			description:
				'Owners and admins reach every project; their project list is ignored',
		}),
		projects: z.array(memberProjectAccessSchema),
	})
);

export type MemberAccessDto = z.input<typeof memberAccessSchema>;

export const replaceMemberAccessSchema = contract(
	'ReplaceMemberAccess',
	z.strictObject({
		projects: z
			.array(z.strictObject(projectAccessShape))
			.max(MEMBER_ACCESS_PROJECT_LIMIT)
			.meta({
				description:
					'Every project the member can access; replaces the current list. Listing a service also grants its environment.',
			}),
	})
);

export type ReplaceMemberAccessDto = z.output<typeof replaceMemberAccessSchema>;

export function toMemberProjectAccessDto(
	access: Pick<MemberAccess, 'projectId' | 'environmentIds' | 'serviceIds'>
): MemberProjectAccessDto {
	return {
		projectId: access.projectId,
		environmentIds: access.environmentIds,
		serviceIds: access.serviceIds,
	};
}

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
import type { Invitation } from '../entities/invitation.entity';
import { memberRoles } from './fields/member-roles.field';

export const organizationInvitationSchema = contract(
	'OrganizationInvitation',
	z.object({
		id: z.uuid(),
		email: z.string(),
		roles: z.array(z.string()).meta({
			description: 'The roles the person gets when they accept',
		}),
		inviterId: z.uuid().meta({ description: 'The user who sent it' }),
		expiresAt: z.iso.datetime(),
		createdAt: z.iso.datetime(),
	})
);

export type OrganizationInvitationDto = z.input<
	typeof organizationInvitationSchema
>;

export function toOrganizationInvitationDto(
	invitation: Invitation
): OrganizationInvitationDto {
	return {
		id: invitation.id,
		email: invitation.email,
		roles: parseOrganizationRoles(invitation.role ?? ''),
		inviterId: invitation.inviterId,
		expiresAt: invitation.expiresAt.toISOString(),
		createdAt: invitation.createdAt.toISOString(),
	};
}

export const organizationInvitationListSchema = contract(
	'OrganizationInvitationList',
	z.object({
		items: z.array(organizationInvitationSchema).meta({
			description: 'Pending invitations that have not expired, newest first',
		}),
	})
);

export type OrganizationInvitationListDto = z.input<
	typeof organizationInvitationListSchema
>;

export const createOrganizationInvitationSchema = contract(
	'CreateOrganizationInvitation',
	z.strictObject({
		email: z
			.email()
			.transform((email) => email.toLowerCase())
			.meta({ example: 'ada@example.com' }),
		roles: memberRoles,
	})
);

export type CreateOrganizationInvitationDto = z.output<
	typeof createOrganizationInvitationSchema
>;

/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
export const ORGANIZATION_ERROR = {
	ORGANIZATION_NOT_FOUND: {
		code: 'ORGANIZATION_NOT_FOUND',
		message: 'Organization not found',
	},
	PERSONAL_ORGANIZATION_UNDELETABLE: {
		code: 'PERSONAL_ORGANIZATION_UNDELETABLE',
		message: 'A personal organization cannot be deleted',
	},
	PERSONAL_ORGANIZATION_UNSHARABLE: {
		code: 'PERSONAL_ORGANIZATION_UNSHARABLE',
		message: 'A personal organization cannot have other members',
	},
	PERSONAL_ORGANIZATION_UNLEAVABLE: {
		code: 'PERSONAL_ORGANIZATION_UNLEAVABLE',
		message: 'You cannot leave your personal organization',
	},
	PERSONAL_ORGANIZATION_ROLE_FIXED: {
		code: 'PERSONAL_ORGANIZATION_ROLE_FIXED',
		message: 'The owner of a personal organization cannot change roles',
	},
	ORGANIZATION_SLUG_RESERVED: {
		code: 'ORGANIZATION_SLUG_RESERVED',
		message: 'Organization slugs cannot start with a reserved prefix',
	},
	ORGANIZATION_SUSPENDED: {
		code: 'ORGANIZATION_SUSPENDED',
		message: `The organization is suspended. Contact ${SUPPORT_EMAIL} to restore access.`,
	},
	BASE_ROLE_REQUIRED: {
		code: 'ORGANIZATION_BASE_ROLE_REQUIRED',
		message: 'Assign exactly one of the owner, admin or member roles',
	},
	ROLE_ABOVE_OWN_PERMISSIONS: {
		code: 'ORGANIZATION_ROLE_ABOVE_OWN_PERMISSIONS',
		message:
			'You can only assign roles whose permissions you hold yourself. Ask an owner or admin of the organization to assign this role.',
	},
	MEMBER_ABOVE_OWN_PERMISSIONS: {
		code: 'ORGANIZATION_MEMBER_ABOVE_OWN_PERMISSIONS',
		message:
			'You can only change or remove members whose permissions you hold yourself. Ask an owner or admin of the organization to do this.',
	},
	CREATION_LIMIT_REACHED: {
		code: 'YOU_HAVE_REACHED_THE_MAXIMUM_NUMBER_OF_ORGANIZATIONS',
		message: 'You have reached the maximum number of organizations',
	},
	ORGANIZATION_NAME_INVALID: {
		code: 'ORGANIZATION_NAME_INVALID',
		message: 'The organization name is not valid',
	},
	ORGANIZATION_SLUG_INVALID: {
		code: 'ORGANIZATION_SLUG_INVALID',
		message: 'The organization slug is not valid',
	},
	ROLE_NAME_INVALID: {
		code: 'ORGANIZATION_ROLE_NAME_INVALID',
		message: 'The role name is not valid',
	},
	ROLE_DESCRIPTION_INVALID: {
		code: 'ORGANIZATION_ROLE_DESCRIPTION_INVALID',
		message: 'The role description is not valid',
	},
	ROLE_PERMISSION_NEEDS_ALL_PROJECTS: {
		code: 'ORGANIZATION_ROLE_PERMISSION_NEEDS_ALL_PROJECTS',
		message:
			'Custom roles cannot change webhooks or notification channels. These receive data of every project, so only owners and admins can change them.',
	},
	ROLE_RENAME_ASSIGNED: {
		code: 'ORGANIZATION_ROLE_RENAME_ASSIGNED',
		message:
			'A role that members or pending invitations hold cannot be renamed. Give them another role first, or create a new role with the name you want.',
	},
	CONTEXT_CHANGED: {
		code: 'ORGANIZATION_CONTEXT_CHANGED',
		message:
			'Your active organization changed because you switched it or lost access to it. Reload and try again.',
	},
} as const;

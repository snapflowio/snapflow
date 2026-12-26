/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CUSTOM_ROLE_STATEMENT,
	ORGANIZATION_STATEMENT,
	organizationRoleDescriptionSchema,
	organizationRoleNameSchema,
} from '@snapflow/organization-access';
import { APIError } from 'better-auth/api';
import type { AuthMiddlewareContext } from '../../auth/better-auth/hooks/request-session';
import { AUTH_PATH } from '../../auth/constants/auth-paths.constants';
import { parseIdentityField } from '../../auth/utils/identity-field.util';
import { isRecord } from '../../common/utils/is-record.util';
import { stringField } from '../../common/utils/string-field.util';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import { grantsPermission } from '../utils/organization-permissions.util';

interface RoleDefinitionInput {
	name: string | null;
	description: string | null;
	permission: unknown;
}

const ROLE_DEFINITION_READERS: Readonly<
	Record<string, (body: unknown) => RoleDefinitionInput>
> = {
	[AUTH_PATH.ORGANIZATION_CREATE_ROLE]: (body) => ({
		name: stringField(body, 'role') ?? '',
		description: stringField(body, 'additionalFields', 'description'),
		permission: isRecord(body) ? body.permission : undefined,
	}),
	[AUTH_PATH.ORGANIZATION_UPDATE_ROLE]: (body) => ({
		name: stringField(body, 'data', 'roleName'),
		description: stringField(body, 'data', 'description'),
		permission:
			isRecord(body) && isRecord(body.data) ? body.data.permission : undefined,
	}),
};

function needsAllProjects(resource: string, action: string): boolean {
	return (
		grantsPermission(ORGANIZATION_STATEMENT, { resource, action }) &&
		!grantsPermission(CUSTOM_ROLE_STATEMENT, { resource, action })
	);
}

function assertCustomRolePermission(permission: unknown): void {
	if (!isRecord(permission)) return;
	const refused = Object.entries(permission).some(
		([resource, actions]) =>
			Array.isArray(actions) &&
			actions.some(
				(action) =>
					typeof action === 'string' && needsAllProjects(resource, action)
			)
	);
	if (!refused) return;
	throw APIError.from(
		'BAD_REQUEST',
		ORGANIZATION_ERROR.ROLE_PERMISSION_NEEDS_ALL_PROJECTS
	);
}

export function assertRoleDefinitionValid(
	context: AuthMiddlewareContext
): void {
	const read = ROLE_DEFINITION_READERS[context.path];
	if (!read) return;
	const { name, description, permission } = read(context.body);
	if (name !== null) {
		parseIdentityField(
			organizationRoleNameSchema,
			name,
			ORGANIZATION_ERROR.ROLE_NAME_INVALID
		);
	}
	if (description !== null) {
		parseIdentityField(
			organizationRoleDescriptionSchema,
			description,
			ORGANIZATION_ERROR.ROLE_DESCRIPTION_INVALID
		);
	}
	assertCustomRolePermission(permission);
}

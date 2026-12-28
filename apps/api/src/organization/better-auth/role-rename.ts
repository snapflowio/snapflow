/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APIError } from 'better-auth/api';
import {
	type AuthMiddlewareContext,
	resolveRequestSession,
} from '../../auth/better-auth/hooks/request-session';
import { AUTH_PATH } from '../../auth/constants/auth-paths.constants';
import { stringField } from '../../common/utils/string-field.util';
import { isValidUuid } from '../../common/utils/uuid.util';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import type {
	CustomRoleReference,
	OrganizationService,
} from '../services/organization.service';
import { requestOrganizationId } from './request-organization';

export type RoleRenameDependencies = Pick<
	OrganizationService,
	'findMembership' | 'findCustomRole' | 'isRoleAssigned'
>;

function roleReference(body: unknown): CustomRoleReference | null {
	const role = stringField(body, 'roleName');
	if (role) return { role };
	const id = stringField(body, 'roleId');
	return id && isValidUuid(id) ? { id } : null;
}

export async function assertRoleRenameAllowed(
	context: AuthMiddlewareContext,
	organizations: RoleRenameDependencies
): Promise<void> {
	if (context.path !== AUTH_PATH.ORGANIZATION_UPDATE_ROLE) return;
	const renamedTo = stringField(context.body, 'data', 'roleName');
	const reference = roleReference(context.body);
	if (!renamedTo || !reference) return;
	const session = await resolveRequestSession(context);
	if (!session) return;
	const organizationId = requestOrganizationId(context.body, session);
	if (!organizationId || !isValidUuid(organizationId)) return;
	if (!(await organizations.findMembership(organizationId, session.user.id))) {
		return;
	}
	const stored = await organizations.findCustomRole(organizationId, reference);
	if (
		!stored ||
		stored.role === renamedTo ||
		!(await organizations.isRoleAssigned(organizationId, stored.role))
	) {
		return;
	}
	throw APIError.from('BAD_REQUEST', ORGANIZATION_ERROR.ROLE_RENAME_ASSIGNED);
}

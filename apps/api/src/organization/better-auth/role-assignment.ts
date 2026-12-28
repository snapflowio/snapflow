/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getCurrentAuthEndpointContext } from '@better-auth/core/context';
import type { GenericEndpointContext } from 'better-auth';
import { APIError } from 'better-auth/api';
import type { OrganizationOptions } from 'better-auth/plugins/organization';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import type { OrganizationService } from '../services/organization.service';
import { roleWithinOwn } from '../utils/organization-permissions.util';
import { grantedRolePermissions } from './organization-access-plugin';

export async function assertRoleWithinOwn(
	organizations: Pick<OrganizationService, 'findMembership'>,
	accessOptions: OrganizationOptions,
	organizationId: string,
	role: string,
	error: (typeof ORGANIZATION_ERROR)[keyof typeof ORGANIZATION_ERROR] = ORGANIZATION_ERROR.ROLE_ABOVE_OWN_PERMISSIONS
): Promise<void> {
	const context = getCurrentAuthEndpointContext() as GenericEndpointContext;
	const userId = context.context.session?.user.id;
	const own = userId
		? await organizations.findMembership(organizationId, userId)
		: null;
	if (
		own &&
		(await roleWithinOwn(
			(grantedRole, requested) =>
				grantedRolePermissions(
					accessOptions,
					organizationId,
					grantedRole,
					requested,
					context
				),
			own.role,
			role
		))
	) {
		return;
	}
	throw APIError.from('FORBIDDEN', error);
}

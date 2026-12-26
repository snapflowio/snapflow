/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ORGANIZATION_ROLE } from '@snapflow/organization-access';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { GitProvider } from '../entities/git-provider.entity';

const MANAGER_ROLES: ReadonlySet<string> = new Set([
	ORGANIZATION_ROLE.OWNER,
	ORGANIZATION_ROLE.ADMIN,
]);

export function isOrganizationManager({
	memberRoles,
}: Pick<OrganizationAuthContext, 'memberRoles'>): boolean {
	return memberRoles.some((role) => MANAGER_ROLES.has(role));
}

export function managesGitProvider(
	authContext: OrganizationAuthContext,
	{ createdBy }: Pick<GitProvider, 'createdBy'>
): boolean {
	return createdBy === authContext.userId || isOrganizationManager(authContext);
}

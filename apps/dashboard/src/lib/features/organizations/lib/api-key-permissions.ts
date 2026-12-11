/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CREDENTIAL_ASSIGNABLE_STATEMENT,
	SYSTEM_ADMIN_CREDENTIAL_PERMISSIONS,
} from '@snapflow/organization-access';
import {
	type OrganizationPermission,
	toOrganizationPermission,
} from './organization-permission.ts';
import {
	permissionKey,
	permissionKeys,
	resourceLabel,
	type ScopeResource,
} from './organization-resources.ts';

export interface ApiKeyScopeOption {
	label: string;
	permission: OrganizationPermission;
	value: string;
}

export const API_KEY_SCOPE_OPTIONS: readonly ApiKeyScopeOption[] =
	Object.entries(CREDENTIAL_ASSIGNABLE_STATEMENT).flatMap(
		([resource, actions]) =>
			actions.flatMap((action) => {
				const permission = toOrganizationPermission(resource, action);
				return permission
					? [
							{
								label: `${resourceLabel(resource)}: ${action}`,
								permission,
								value: permissionKey(resource, action),
							},
						]
					: [];
			})
	);

const SYSTEM_ADMIN_SCOPES: ReadonlySet<string> = new Set(
	permissionKeys(SYSTEM_ADMIN_CREDENTIAL_PERMISSIONS)
);

export function isSystemAdminScope(option: ApiKeyScopeOption): boolean {
	return SYSTEM_ADMIN_SCOPES.has(option.value);
}

export function visibleScopeResources(
	resources: readonly ScopeResource[],
	grantable: ReadonlySet<string>
): ScopeResource[] {
	return resources.flatMap((entry) => {
		const actions = entry.actions.filter((action) => {
			const key = permissionKey(entry.resource, action);
			return !SYSTEM_ADMIN_SCOPES.has(key) || grantable.has(key);
		});
		return actions.length > 0 ? [{ ...entry, actions }] : [];
	});
}

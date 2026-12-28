/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ORGANIZATION_ROLE,
	ORGANIZATION_STATEMENT,
	type OrganizationResource,
	type OrganizationStatement,
} from '@snapflow/organization-access';
import { isOrganizationResource } from './organization-resources.ts';

type OrganizationAction<Resource extends OrganizationResource> =
	OrganizationStatement[Resource][number];

export type OrganizationPermission = {
	[Resource in OrganizationResource]: Record<
		Resource,
		[OrganizationAction<Resource>]
	>;
}[OrganizationResource];

export type OrganizationAccess =
	| OrganizationPermission
	| readonly OrganizationPermission[];

export const SANDBOX_ACCESS: OrganizationAccess = [
	{ sandboxes: ['read'] },
	{ sandboxes: ['write'] },
	{ sandboxes: ['delete'] },
];

export const SNAPSHOT_ACCESS: OrganizationAccess = [
	{ snapshots: ['read'] },
	{ snapshots: ['write'] },
	{ snapshots: ['delete'] },
];

export interface ResourceActionPermissions {
	canDelete: boolean;
	canWrite: boolean;
}

const ALL_PROJECTS_ROLES: ReadonlySet<string> = new Set([
	ORGANIZATION_ROLE.OWNER,
	ORGANIZATION_ROLE.ADMIN,
]);

export function seesAllProjects(role: string): boolean {
	return ALL_PROJECTS_ROLES.has(role);
}

type GrantedActions = Readonly<Record<string, readonly string[] | undefined>>;

export function grantsAccess(
	granted: GrantedActions,
	access: OrganizationAccess
): boolean {
	return [access]
		.flat()
		.some((permission) =>
			Object.entries<readonly string[]>(permission).every(
				([resource, actions]) =>
					actions.every(
						(action) => granted[resource]?.includes(action) ?? false
					)
			)
		);
}

function isStatementAction(
	resource: OrganizationResource,
	action: string
): boolean {
	const known: readonly string[] = ORGANIZATION_STATEMENT[resource];
	return known.includes(action);
}

function isOrganizationPermission(
	value: Readonly<Record<string, string[]>>
): value is OrganizationPermission {
	const entries = Object.entries(value);
	return (
		entries.length === 1 &&
		entries.every(
			([resource, actions]) =>
				isOrganizationResource(resource) &&
				actions.length === 1 &&
				actions.every((action) => isStatementAction(resource, action))
		)
	);
}

export function toOrganizationPermission(
	resource: string,
	action: string
): OrganizationPermission | null {
	const candidate = { [resource]: [action] };
	return isOrganizationPermission(candidate) ? candidate : null;
}

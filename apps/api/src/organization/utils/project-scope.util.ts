/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MemberAccess } from '../entities/member-access.entity';

export interface ProjectGrant {
	environmentIds: ReadonlySet<string> | null;
	serviceIds: ReadonlySet<string> | null;
}

export type ProjectScope =
	| { unrestricted: true }
	| { unrestricted: false; grants: ReadonlyMap<string, ProjectGrant> };

export interface ProjectLocation {
	projectId: string | null;
	environmentId?: string | null;
	serviceId?: string | null;
}

export interface ScopedProjectLocation extends ProjectLocation {
	organizationId: string;
}

export const UNRESTRICTED_PROJECT_SCOPE: ProjectScope = { unrestricted: true };

const FULL_PROJECT_GRANT: ProjectGrant = {
	environmentIds: null,
	serviceIds: null,
};

function toSet(ids: readonly string[] | null): ReadonlySet<string> | null {
	return ids === null ? null : new Set(ids);
}

function includes(ids: ReadonlySet<string> | null, id: string): boolean {
	return ids === null || ids.has(id);
}

function includesAll(
	granted: ReadonlySet<string> | null,
	ids: readonly string[] | null
): boolean {
	return granted === null || (ids?.every((id) => granted.has(id)) ?? false);
}

export function memberProjectScope(
	rows: readonly Pick<
		MemberAccess,
		'projectId' | 'environmentIds' | 'serviceIds'
	>[]
): ProjectScope {
	return {
		unrestricted: false,
		grants: new Map(
			rows.map((row) => [
				row.projectId,
				{
					environmentIds: toSet(row.environmentIds),
					serviceIds: toSet(row.serviceIds),
				},
			])
		),
	};
}

export function restrictProjectScope(
	scope: ProjectScope,
	projectIds: readonly string[]
): ProjectScope {
	if (scope.unrestricted) {
		return {
			unrestricted: false,
			grants: new Map(projectIds.map((id) => [id, FULL_PROJECT_GRANT])),
		};
	}
	return {
		unrestricted: false,
		grants: new Map(
			projectIds.flatMap((id) => {
				const grant = scope.grants.get(id);
				return grant ? [[id, grant] as const] : [];
			})
		),
	};
}

export function scopeAllows(
	scope: ProjectScope,
	location: ProjectLocation
): boolean {
	if (scope.unrestricted) return true;
	if (!location.projectId) return false;
	const grant = scope.grants.get(location.projectId);
	if (!grant) return false;
	if (
		location.environmentId &&
		!includes(grant.environmentIds, location.environmentId)
	) {
		return false;
	}
	return !location.serviceId || includes(grant.serviceIds, location.serviceId);
}

export function reachesLocation(
	memberScope: ProjectScope,
	keyProjectIds: readonly string[] | null,
	location: ProjectLocation
): boolean {
	if (!location.projectId) return keyProjectIds === null;
	return scopeAllows(
		keyProjectIds
			? restrictProjectScope(memberScope, keyProjectIds)
			: memberScope,
		location
	);
}

export function scopeCovers(
	scope: ProjectScope,
	{
		projectId,
		environmentIds,
		serviceIds,
	}: Pick<MemberAccess, 'projectId' | 'environmentIds' | 'serviceIds'>
): boolean {
	if (scope.unrestricted) return true;
	const grant = scope.grants.get(projectId);
	return (
		grant !== undefined &&
		includesAll(grant.environmentIds, environmentIds) &&
		includesAll(grant.serviceIds, serviceIds)
	);
}

export function scopedProjectIds(scope: ProjectScope): string[] | null {
	return scope.unrestricted ? null : [...scope.grants.keys()];
}

export function intersectIds(
	lists: readonly (readonly string[] | null)[]
): string[] | null {
	const present = lists.filter((list) => list !== null);
	const [first, ...rest] = present;
	if (!first) return null;
	const others = rest.map((list) => new Set(list));
	return first.filter((id) => others.every((set) => set.has(id)));
}

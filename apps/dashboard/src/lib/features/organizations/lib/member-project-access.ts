/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type {
	MemberAccess,
	MemberProjectAccess,
	ReplaceMemberAccess,
} from '@snapflow/api-client';

export type ProjectGrants = ReadonlyMap<string, MemberProjectAccess>;

export interface ProjectScope {
	projectId: string;
	environmentIds: readonly string[];
	serviceIdsOf: (environmentIds: readonly string[]) => readonly string[];
}

export function toProjectGrants(
	access: MemberAccess | undefined
): ProjectGrants {
	return new Map(
		(access?.projects ?? []).map((grant) => [grant.projectId, grant])
	);
}

export function toReplaceMemberAccess(
	grants: ProjectGrants
): ReplaceMemberAccess {
	return { projects: [...grants.values()] };
}

export function environmentGranted(
	grant: MemberProjectAccess | undefined,
	environmentId: string
): boolean {
	if (!grant) return false;
	return grant.environmentIds?.includes(environmentId) ?? true;
}

export function serviceGranted(
	grant: MemberProjectAccess | undefined,
	environmentId: string,
	serviceId: string
): boolean {
	if (!environmentGranted(grant, environmentId)) return false;
	return grant?.serviceIds?.includes(serviceId) ?? true;
}

function withGrant(
	grants: ProjectGrants,
	projectId: string,
	grant: MemberProjectAccess | null
): ProjectGrants {
	const next = new Map(grants);
	if (grant) next.set(projectId, grant);
	else next.delete(projectId);
	return next;
}

function grantedEnvironmentIds(
	grant: MemberProjectAccess,
	scope: ProjectScope
): string[] {
	return grant.environmentIds ?? [...scope.environmentIds];
}

export function toggleProject(
	grants: ProjectGrants,
	projectId: string,
	on: boolean
): ProjectGrants {
	return withGrant(
		grants,
		projectId,
		on ? { projectId, environmentIds: null, serviceIds: null } : null
	);
}

export function toggleEnvironment(
	grants: ProjectGrants,
	scope: ProjectScope,
	environmentId: string,
	on: boolean
): ProjectGrants {
	const grant = grants.get(scope.projectId);
	if (on) {
		const environmentIds = grant
			? [...grantedEnvironmentIds(grant, scope), environmentId]
			: [environmentId];
		return withGrant(grants, scope.projectId, {
			projectId: scope.projectId,
			environmentIds: [...new Set(environmentIds)],
			serviceIds: grant?.serviceIds
				? [
						...new Set([
							...grant.serviceIds,
							...scope.serviceIdsOf([environmentId]),
						]),
					]
				: null,
		});
	}
	if (!grant) return grants;
	const environmentIds = grantedEnvironmentIds(grant, scope).filter(
		(id) => id !== environmentId
	);
	const removedServices = new Set(scope.serviceIdsOf([environmentId]));
	return withGrant(grants, scope.projectId, {
		projectId: scope.projectId,
		environmentIds,
		serviceIds:
			grant.serviceIds?.filter((id) => !removedServices.has(id)) ?? null,
	});
}

function addedServiceGrant(
	grant: MemberProjectAccess | undefined,
	scope: ProjectScope,
	environmentId: string,
	serviceId: string
): MemberProjectAccess {
	if (!grant) {
		return {
			projectId: scope.projectId,
			environmentIds: [environmentId],
			serviceIds: [serviceId],
		};
	}
	const environmentIds = grant.environmentIds
		? [...new Set([...grant.environmentIds, environmentId])]
		: null;
	const currentServices =
		grant.serviceIds ?? scope.serviceIdsOf(grantedEnvironmentIds(grant, scope));
	return {
		projectId: scope.projectId,
		environmentIds,
		serviceIds: [...new Set([...currentServices, serviceId])],
	};
}

export function toggleService(
	grants: ProjectGrants,
	scope: ProjectScope,
	environmentId: string,
	serviceId: string,
	on: boolean
): ProjectGrants {
	const grant = grants.get(scope.projectId);
	if (on) {
		if (serviceGranted(grant, environmentId, serviceId)) return grants;
		return withGrant(
			grants,
			scope.projectId,
			addedServiceGrant(grant, scope, environmentId, serviceId)
		);
	}
	if (!grant) return grants;
	const currentServices =
		grant.serviceIds ?? scope.serviceIdsOf(grantedEnvironmentIds(grant, scope));
	return withGrant(grants, scope.projectId, {
		...grant,
		serviceIds: currentServices.filter((id) => id !== serviceId),
	});
}

export const GrantState = {
	None: 'none',
	Partial: 'partial',
	Full: 'full',
} as const;
export type GrantState = (typeof GrantState)[keyof typeof GrantState];

export function projectGrantState(
	grant: MemberProjectAccess | undefined
): GrantState {
	if (!grant) return GrantState.None;
	return grant.environmentIds === null && grant.serviceIds === null
		? GrantState.Full
		: GrantState.Partial;
}

export function environmentGrantState(
	grant: MemberProjectAccess | undefined,
	environmentId: string,
	serviceIds: readonly string[]
): GrantState {
	if (!environmentGranted(grant, environmentId)) return GrantState.None;
	if (!grant?.serviceIds) return GrantState.Full;
	const granted = grantedServiceCount(grant, environmentId, serviceIds);
	return granted === serviceIds.length ? GrantState.Full : GrantState.Partial;
}

export function grantedEnvironmentCount(
	grant: MemberProjectAccess | undefined,
	environmentCount: number
): number {
	if (!grant) return 0;
	return grant.environmentIds?.length ?? environmentCount;
}

export function grantedServiceCount(
	grant: MemberProjectAccess | undefined,
	environmentId: string,
	serviceIds: readonly string[]
): number {
	return serviceIds.filter((serviceId) =>
		serviceGranted(grant, environmentId, serviceId)
	).length;
}

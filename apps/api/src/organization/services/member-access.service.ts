/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { ApiKey } from '../../auth/entities/api-key.entity';
import {
	AUTH_CREDENTIAL_TYPES,
	type AuthCredential,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { Member } from '../entities/member.entity';
import { MemberAccess } from '../entities/member-access.entity';
import { MEMBER_ACCESS_ERRORS } from '../exceptions/member-access.exception';
import {
	type EnvironmentTarget,
	environmentTarget,
} from '../queries/environment-target.query';
import {
	organizationProjectIds,
	projectEnvironments,
	projectServices,
} from '../queries/project-location.query';
import { reachesEveryProject } from '../utils/organization-permissions.util';
import {
	memberProjectScope,
	type ProjectLocation,
	type ProjectScope,
	restrictProjectScope,
	scopeAllows,
	scopedProjectIds,
	UNRESTRICTED_PROJECT_SCOPE,
} from '../utils/project-scope.util';

type ProjectScopeMember = Pick<
	OrganizationAuthContext,
	'memberId' | 'memberRoles'
>;

export interface ProjectScopeSubject extends ProjectScopeMember {
	credential: Pick<AuthCredential, 'type' | 'id'> & {
		projectIds?: string[] | null;
	};
}

export interface ReachableEnvironments {
	environmentIds: string[];
	outsideProjects: boolean;
}

export function reachesEnvironment(
	reachable: ReachableEnvironments | null,
	environmentId: string | null
): boolean {
	if (!reachable) return true;
	return environmentId === null
		? reachable.outsideProjects
		: reachable.environmentIds.includes(environmentId);
}

export interface CreatorGrant {
	organizationId: string;
	userId: string;
	projectId: string;
	environmentId?: string;
	serviceId?: string;
}

export interface ServiceMoveAccess {
	organizationId: string;
	userId: string;
	serviceId: string;
	sourceProjectId: string;
	projectId: string;
	environmentId: string;
}

function appendId(
	ids: string[] | null,
	id: string | undefined
): string[] | null {
	if (ids === null || !id || ids.includes(id)) return ids;
	return [...ids, id];
}

@Injectable()
export class MemberAccessService {
	constructor(private readonly entityManager: EntityManager) {}

	async scopeOf(context: ProjectScopeSubject): Promise<ProjectScope> {
		return this.withinApiKey(context, await this.memberScope(context));
	}

	async allows(
		context: ProjectScopeSubject,
		location: ProjectLocation
	): Promise<boolean> {
		return location.projectId
			? scopeAllows(await this.scopeOf(context), location)
			: this.reachesOutsideProjects(context);
	}

	async reachesOutsideProjects(context: ProjectScopeSubject): Promise<boolean> {
		return (await this.apiKeyProjectIds(context)) === null;
	}

	async reachableEnvironments(
		context: OrganizationAuthContext
	): Promise<ReachableEnvironments | null> {
		const scope = await this.scopeOf(context);
		const projectIds = scopedProjectIds(scope);
		if (!projectIds) return null;
		const environments = await projectEnvironments(
			this.entityManager.fork(),
			context.organizationId,
			projectIds
		);
		return {
			environmentIds: environments
				.filter((environment) => scopeAllows(scope, environment))
				.map(({ environmentId }) => environmentId),
			outsideProjects: await this.reachesOutsideProjects(context),
		};
	}

	async environmentTarget(
		context: OrganizationAuthContext,
		environmentId: string
	): Promise<EnvironmentTarget | null> {
		const found = await environmentTarget(this.entityManager.fork(), {
			organizationId: context.organizationId,
			memberId: context.memberId,
			environmentId,
		});
		if (!found) return null;
		const { grant, ...target } = found;
		const scope = await this.withinApiKey(
			context,
			reachesEveryProject(context.memberRoles)
				? UNRESTRICTED_PROJECT_SCOPE
				: memberProjectScope(grant ? [grant] : [])
		);
		return scopeAllows(scope, {
			projectId: target.project.id,
			environmentId: target.id,
		})
			? target
			: null;
	}

	async scopedServiceIds(
		context: OrganizationAuthContext
	): Promise<string[] | null> {
		const scope = await this.scopeOf(context);
		const projectIds = scopedProjectIds(scope);
		if (!projectIds) return null;
		const services = await projectServices(
			this.entityManager.fork(),
			context.organizationId,
			projectIds
		);
		return services
			.filter((service) => scopeAllows(scope, service))
			.map(({ serviceId }) => serviceId);
	}

	async reachableProjects(
		context: OrganizationAuthContext,
		projectIds: readonly string[]
	): Promise<string[]> {
		const unique = [...new Set(projectIds)];
		const [scope, found] = await Promise.all([
			this.scopeOf(context),
			organizationProjectIds(
				this.entityManager.fork(),
				context.organizationId,
				unique
			),
		]);
		if (
			found.length !== unique.length ||
			!unique.every((projectId) => scopeAllows(scope, { projectId }))
		) {
			throw MEMBER_ACCESS_ERRORS.projectsNotFound();
		}
		return unique;
	}

	async assertMayAddProjects(context: ProjectScopeSubject): Promise<void> {
		if (await this.apiKeyProjectIds(context)) {
			throw MEMBER_ACCESS_ERRORS.keyLimitedToProjects();
		}
	}

	async scopeApiKey(apiKeyId: string, projectIds: string[]): Promise<void> {
		await this.entityManager
			.fork()
			.nativeUpdate(ApiKey, { id: apiKeyId }, { projectIds });
	}

	async grantCreator(
		manager: EntityManager,
		{
			organizationId,
			userId,
			projectId,
			environmentId,
			serviceId,
		}: CreatorGrant
	): Promise<void> {
		const member = await manager.findOne(
			Member,
			{ organizationId, userId },
			{ fields: ['id'] }
		);
		if (!member) return;
		await manager
			.createQueryBuilder(MemberAccess)
			.insert({
				id: randomUUID(),
				memberId: member.id,
				projectId,
				environmentIds: [],
				serviceIds: [],
			})
			.onConflict(['memberId', 'projectId'])
			.ignore()
			.execute();
		const access = await manager.findOneOrFail(
			MemberAccess,
			{ memberId: member.id, projectId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
		access.environmentIds = appendId(access.environmentIds, environmentId);
		access.serviceIds = appendId(access.serviceIds, serviceId);
		await manager.flush();
	}

	async followServiceMove(
		manager: EntityManager,
		{ sourceProjectId, ...grant }: ServiceMoveAccess
	): Promise<void> {
		const { projectId, serviceId } = grant;
		if (sourceProjectId !== projectId) {
			const rows = await manager.find(
				MemberAccess,
				{ projectId: { $in: [sourceProjectId, projectId] } },
				{
					lockMode: LockMode.PESSIMISTIC_WRITE,
					orderBy: { id: QueryOrder.ASC },
					refresh: true,
				}
			);
			const granted = rows.filter(
				(row) =>
					row.projectId === sourceProjectId &&
					row.serviceIds?.includes(serviceId)
			);
			for (const source of granted) {
				source.serviceIds = (source.serviceIds ?? []).filter(
					(id) => id !== serviceId
				);
				const target = rows.find(
					(row) =>
						row.projectId === projectId && row.memberId === source.memberId
				);
				if (target) target.serviceIds = appendId(target.serviceIds, serviceId);
			}
			await manager.flush();
		}
		await this.grantCreator(manager, grant);
	}

	private async withinApiKey(
		context: ProjectScopeSubject,
		scope: ProjectScope
	): Promise<ProjectScope> {
		const projectIds = await this.apiKeyProjectIds(context);
		return projectIds ? restrictProjectScope(scope, projectIds) : scope;
	}

	async memberScopes(
		members: readonly ProjectScopeMember[]
	): Promise<Map<string, ProjectScope>> {
		const limitedIds = members
			.filter(({ memberRoles }) => !reachesEveryProject(memberRoles))
			.map(({ memberId }) => memberId);
		const rows =
			limitedIds.length === 0
				? []
				: await this.entityManager.fork().find(
						MemberAccess,
						{ memberId: { $in: limitedIds } },
						{
							fields: ['memberId', 'projectId', 'environmentIds', 'serviceIds'],
						}
					);
		const grants = Map.groupBy(rows, ({ memberId }) => memberId);
		return new Map(
			members.map(({ memberId, memberRoles }) => [
				memberId,
				reachesEveryProject(memberRoles)
					? UNRESTRICTED_PROJECT_SCOPE
					: memberProjectScope(grants.get(memberId) ?? []),
			])
		);
	}

	private async memberScope(
		context: ProjectScopeSubject
	): Promise<ProjectScope> {
		const scopes = await this.memberScopes([context]);
		return scopes.get(context.memberId) ?? memberProjectScope([]);
	}

	private async apiKeyProjectIds({
		credential,
	}: ProjectScopeSubject): Promise<string[] | null> {
		if (credential.type !== AUTH_CREDENTIAL_TYPES.API_KEY) return null;
		if (credential.projectIds !== undefined) return credential.projectIds;
		const key = await this.entityManager
			.fork()
			.findOne(ApiKey, { id: credential.id }, { fields: ['projectIds'] });
		return key?.projectIds ?? null;
	}
}

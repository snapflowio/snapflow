/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { parseOrganizationRoles } from '@snapflow/organization-access';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type MemberAccessDto,
	type ReplaceMemberAccessDto,
	toMemberProjectAccessDto,
} from '../../organization/dto/member-access.dto';
import { Member } from '../../organization/entities/member.entity';
import { MemberAccess } from '../../organization/entities/member-access.entity';
import { MEMBER_ACCESS_ERRORS } from '../../organization/exceptions/member-access.exception';
import {
	organizationProjectIds,
	projectEnvironments,
	projectServices,
} from '../../organization/queries/project-location.query';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	normalizeProjectAccess,
	type ProjectResources,
	projectResources,
} from '../../organization/utils/member-access.util';
import { reachesEveryProject } from '../../organization/utils/organization-permissions.util';
import {
	memberProjectScope,
	scopeCovers,
} from '../../organization/utils/project-scope.util';
import { OrganizationAccessService } from './organization-access.service';

@Injectable()
export class MemberAccessEditorService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService,
		private readonly organizationAccess: OrganizationAccessService
	) {}

	async find(
		organizationId: string,
		memberId: string
	): Promise<MemberAccessDto> {
		const manager = this.entityManager.fork();
		const member = await this.requireMember(manager, organizationId, memberId);
		const rows = await manager.find(MemberAccess, { memberId });
		const resources = await this.resources(
			manager,
			organizationId,
			rows.map(({ projectId }) => projectId)
		);
		return {
			memberId,
			unrestricted: reachesEveryProject(parseOrganizationRoles(member.role)),
			projects: rows.map((row) =>
				toMemberProjectAccessDto({
					projectId: row.projectId,
					environmentIds: resources.existing(row.environmentIds),
					serviceIds: resources.existing(row.serviceIds),
				})
			),
		};
	}

	async replace(
		context: OrganizationAuthContext,
		memberId: string,
		input: ReplaceMemberAccessDto
	): Promise<MemberAccessDto> {
		const { organizationId } = context;
		const scope = await this.memberAccess.scopeOf(context);
		await this.entityManager.fork().transactional(async (manager) => {
			const member = await this.requireMember(
				manager,
				organizationId,
				memberId,
				LockMode.PESSIMISTIC_WRITE
			);
			if (
				!(await this.organizationAccess.memberWithinOwn(context, member.role))
			) {
				throw MEMBER_ACCESS_ERRORS.memberAboveOwn();
			}
			const projectIds = [
				...new Set(input.projects.map(({ projectId }) => projectId)),
			];
			const found = await organizationProjectIds(
				manager,
				organizationId,
				projectIds
			);
			if (found.length !== projectIds.length) {
				throw MEMBER_ACCESS_ERRORS.projectsNotFound();
			}
			const heldRows = await manager.find(
				MemberAccess,
				{ memberId },
				{ disableIdentityMap: true }
			);
			const resources = await this.resources(manager, organizationId, [
				...new Set([
					...projectIds,
					...heldRows.map(({ projectId }) => projectId),
				]),
			]);
			const granted = input.projects.map((access) =>
				normalizeProjectAccess(access, resources)
			);
			const held = heldRows.map((row) => ({
				projectId: row.projectId,
				environmentIds: resources.existing(row.environmentIds),
				serviceIds: resources.existing(row.serviceIds),
			}));
			const heldScope = memberProjectScope(held);
			if (
				!granted.every(
					(access) =>
						scopeCovers(scope, access) || scopeCovers(heldScope, access)
				)
			) {
				throw MEMBER_ACCESS_ERRORS.outsideOwnAccess();
			}
			const grantedScope = memberProjectScope(granted);
			if (
				!held.every(
					(access) =>
						scopeCovers(grantedScope, access) || scopeCovers(scope, access)
				)
			) {
				throw MEMBER_ACCESS_ERRORS.removalOutsideOwnAccess();
			}
			await manager.nativeDelete(MemberAccess, { memberId });
			for (const access of granted) {
				manager.create(MemberAccess, {
					id: randomUUID(),
					memberId,
					...access,
				});
			}
			await manager.flush();
		});
		return this.find(organizationId, memberId);
	}

	private async requireMember(
		manager: EntityManager,
		organizationId: string,
		memberId: string,
		lockMode?: LockMode
	): Promise<Member> {
		const member = await manager.findOne(
			Member,
			{ id: memberId, organizationId },
			lockMode ? { lockMode } : {}
		);
		if (!member) throw MEMBER_ACCESS_ERRORS.memberNotFound();
		return member;
	}

	private async resources(
		manager: EntityManager,
		organizationId: string,
		projectIds: readonly string[]
	): Promise<ProjectResources> {
		const environments = await projectEnvironments(
			manager,
			organizationId,
			projectIds
		);
		const services = await projectServices(manager, organizationId, projectIds);
		return projectResources(environments, services);
	}
}

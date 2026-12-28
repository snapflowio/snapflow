/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ORGANIZATION_MEMBERSHIP_LIMIT } from '@snapflow/organization-access';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { OrganizationEvents } from '../../organization/constants/organization-events.constants';
import {
	type OrganizationMemberDto,
	type OrganizationMemberListDto,
	toOrganizationMemberDto,
	type UpdateOrganizationMemberRolesDto,
} from '../../organization/dto/organization-member.dto';
import { Member } from '../../organization/entities/member.entity';
import { OrganizationMembershipChangedEvent } from '../../organization/events/organization-membership-changed.event';
import { MEMBER_ACCESS_ERRORS } from '../../organization/exceptions/member-access.exception';
import { ORGANIZATION_MEMBERSHIP_ERRORS } from '../../organization/exceptions/organization-membership.exception';
import {
	organizationMember,
	organizationMembers,
} from '../../organization/queries/organization-member.query';
import { OrganizationService } from '../../organization/services/organization.service';
import { MemberRoleAssignmentService } from './member-role-assignment.service';

@Injectable()
export class OrganizationMemberDirectoryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly eventEmitter: EventEmitter2,
		private readonly organizations: OrganizationService,
		private readonly roleAssignment: MemberRoleAssignmentService
	) {}

	async list(organizationId: string): Promise<OrganizationMemberListDto> {
		const rows = await organizationMembers(
			this.entityManager.fork(),
			organizationId,
			ORGANIZATION_MEMBERSHIP_LIMIT
		);
		return { items: rows.map(toOrganizationMemberDto) };
	}

	async find(
		organizationId: string,
		memberId: string
	): Promise<OrganizationMemberDto> {
		const row = await organizationMember(
			this.entityManager.fork(),
			organizationId,
			memberId
		);
		if (!row) throw MEMBER_ACCESS_ERRORS.memberNotFound();
		return toOrganizationMemberDto(row);
	}

	async updateRoles(
		context: OrganizationAuthContext,
		memberId: string,
		input: UpdateOrganizationMemberRolesDto
	): Promise<OrganizationMemberDto> {
		const { organizationId } = context;
		const organization = await this.organizations.findOneOrFail(organizationId);
		if (organization.personal) {
			throw ORGANIZATION_MEMBERSHIP_ERRORS.personalRoleFixed();
		}
		const userId = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const member = await this.lockMember(manager, organizationId, memberId);
				await this.roleAssignment.assertManageable(context, member.role);
				member.role = await this.roleAssignment.assignableRole(
					context,
					input.roles
				);
				await manager.flush();
				return member.userId;
			});
		await this.emitMembershipChanged(organizationId, userId);
		return this.find(organizationId, memberId);
	}

	async remove(
		context: OrganizationAuthContext,
		memberId: string
	): Promise<void> {
		const { organizationId } = context;
		const userId = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const member = await this.lockMember(manager, organizationId, memberId);
				await this.roleAssignment.assertManageable(context, member.role);
				manager.remove(member);
				await manager.flush();
				return member.userId;
			});
		await this.emitMembershipChanged(organizationId, userId);
	}

	private async lockMember(
		manager: EntityManager,
		organizationId: string,
		memberId: string
	): Promise<Member> {
		const member = await manager.findOne(
			Member,
			{ id: memberId, organizationId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!member) throw MEMBER_ACCESS_ERRORS.memberNotFound();
		return member;
	}

	private async emitMembershipChanged(
		organizationId: string,
		userId: string
	): Promise<void> {
		await this.eventEmitter.emitAsync(
			OrganizationEvents.MEMBERSHIP_CHANGED,
			new OrganizationMembershipChangedEvent(organizationId, userId)
		);
	}
}

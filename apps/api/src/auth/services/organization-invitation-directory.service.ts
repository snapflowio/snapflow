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
import { Injectable, NotFoundException } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { EmailDeliveryError } from '../../infra/email/exceptions/email-delivery.exception';
import { EmailService } from '../../infra/email/services/email.service';
import {
	ORGANIZATION_INVITATION_PATH,
	ORGANIZATION_INVITATION_TTL_SECONDS,
	ORGANIZATION_PENDING_INVITATION_LIMIT,
} from '../../organization/constants/organization.constants';
import {
	type CreateOrganizationInvitationDto,
	type OrganizationInvitationDto,
	type OrganizationInvitationListDto,
	toOrganizationInvitationDto,
} from '../../organization/dto/organization-invitation.dto';
import {
	CANCELED_INVITATION_STATUS,
	Invitation,
	PENDING_INVITATION_STATUS,
} from '../../organization/entities/invitation.entity';
import { Member } from '../../organization/entities/member.entity';
import { Organization } from '../../organization/entities/organization.entity';
import { ORGANIZATION_MEMBERSHIP_ERRORS } from '../../organization/exceptions/organization-membership.exception';
import { organizationNotFound } from '../../organization/utils/organization-error.util';
import { User } from '../../user/entities/user.entity';
import { MemberRoleAssignmentService } from './member-role-assignment.service';

interface OutgoingInvitation {
	invitation: Invitation;
	organizationName: string;
	invitedBy: string;
}

function invitationExpiry(): Date {
	return new Date(
		Date.now() + ORGANIZATION_INVITATION_TTL_SECONDS * MILLISECONDS_PER_SECOND
	);
}

function pendingFilter(organizationId: string) {
	return {
		organizationId,
		status: PENDING_INVITATION_STATUS,
		expiresAt: { $gt: new Date() },
	};
}

@Injectable()
export class OrganizationInvitationDirectoryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly emailService: EmailService,
		private readonly config: TypedConfigService,
		private readonly roleAssignment: MemberRoleAssignmentService
	) {}

	async list(organizationId: string): Promise<OrganizationInvitationListDto> {
		const invitations = await this.entityManager
			.fork()
			.find(Invitation, pendingFilter(organizationId), {
				orderBy: { createdAt: QueryOrder.DESC },
				limit: ORGANIZATION_PENDING_INVITATION_LIMIT,
			});
		return { items: invitations.map(toOrganizationInvitationDto) };
	}

	async create(
		context: OrganizationAuthContext,
		input: CreateOrganizationInvitationDto
	): Promise<OrganizationInvitationDto> {
		const role = await this.roleAssignment.assignableRole(context, input.roles);
		const outgoing = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const organization = await this.lockOrganization(
					manager,
					context.organizationId
				);
				if (organization.personal) {
					throw ORGANIZATION_MEMBERSHIP_ERRORS.personalUnsharable();
				}
				const invitee = await manager.findOne(User, { email: input.email });
				if (
					invitee &&
					(await manager.count(Member, {
						organizationId: organization.id,
						userId: invitee.id,
					})) > 0
				) {
					throw ORGANIZATION_MEMBERSHIP_ERRORS.alreadyMember();
				}
				await manager.nativeUpdate(
					Invitation,
					{ ...pendingFilter(organization.id), email: input.email },
					{ status: CANCELED_INVITATION_STATUS }
				);
				const pending = await manager.count(
					Invitation,
					pendingFilter(organization.id)
				);
				if (pending >= ORGANIZATION_PENDING_INVITATION_LIMIT) {
					throw ORGANIZATION_MEMBERSHIP_ERRORS.invitationLimitReached(
						ORGANIZATION_PENDING_INVITATION_LIMIT
					);
				}
				const invitation = manager.create(Invitation, {
					id: randomUUID(),
					organizationId: organization.id,
					email: input.email,
					role,
					status: PENDING_INVITATION_STATUS,
					expiresAt: invitationExpiry(),
					inviterId: context.userId,
				});
				await manager.flush();
				return this.outgoingInvitation(
					manager,
					organization,
					invitation,
					context
				);
			});
		await this.send(outgoing, { status: CANCELED_INVITATION_STATUS });
		return toOrganizationInvitationDto(outgoing.invitation);
	}

	async resend(
		context: OrganizationAuthContext,
		invitationId: string
	): Promise<OrganizationInvitationDto> {
		const { previousExpiry, ...outgoing } = await this.entityManager
			.fork()
			.transactional(async (manager) => {
				const organization = await this.lockOrganization(
					manager,
					context.organizationId
				);
				const invitation = await this.pendingInvitation(
					manager,
					organization.id,
					invitationId
				);
				await this.roleAssignment.assertAssignable(
					context,
					invitation.role ?? ''
				);
				const previousExpiry = invitation.expiresAt;
				invitation.expiresAt = invitationExpiry();
				await manager.flush();
				return {
					previousExpiry,
					...(await this.outgoingInvitation(
						manager,
						organization,
						invitation,
						context
					)),
				};
			});
		await this.send(outgoing, { expiresAt: previousExpiry });
		return toOrganizationInvitationDto(outgoing.invitation);
	}

	async cancel(organizationId: string, invitationId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const invitation = await this.pendingInvitation(
				manager,
				organizationId,
				invitationId
			);
			invitation.status = CANCELED_INVITATION_STATUS;
			await manager.flush();
		});
	}

	private async lockOrganization(
		manager: EntityManager,
		organizationId: string
	): Promise<Organization> {
		const organization = await manager.findOne(
			Organization,
			{ id: organizationId, deletedAt: null },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!organization) {
			throw new NotFoundException(organizationNotFound(organizationId));
		}
		return organization;
	}

	private async pendingInvitation(
		manager: EntityManager,
		organizationId: string,
		invitationId: string
	): Promise<Invitation> {
		const invitation = await manager.findOne(
			Invitation,
			{ ...pendingFilter(organizationId), id: invitationId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		if (!invitation) throw ORGANIZATION_MEMBERSHIP_ERRORS.invitationNotFound();
		return invitation;
	}

	private async outgoingInvitation(
		manager: EntityManager,
		organization: Organization,
		invitation: Invitation,
		context: OrganizationAuthContext
	): Promise<OutgoingInvitation> {
		const inviter = await manager.findOne(User, { id: context.userId });
		return {
			invitation,
			organizationName: organization.name,
			invitedBy: inviter?.name || context.email,
		};
	}

	private async send(
		{ invitation, organizationName, invitedBy }: OutgoingInvitation,
		undo: Partial<Pick<Invitation, 'status' | 'expiresAt'>>
	): Promise<void> {
		try {
			await this.emailService.sendOrganizationInvitation({
				invitationId: invitation.id,
				recipient: invitation.email,
				organizationName,
				invitedBy,
				invitationUrl: `${this.config.getOrThrow('dashboardUrl')}${ORGANIZATION_INVITATION_PATH}/${invitation.id}`,
				expiresAt: invitation.expiresAt,
			});
		} catch (error) {
			await this.entityManager.fork().nativeUpdate(
				Invitation,
				{
					id: invitation.id,
					status: PENDING_INVITATION_STATUS,
					expiresAt: invitation.expiresAt,
				},
				undo
			);
			if (error instanceof EmailDeliveryError) {
				throw ORGANIZATION_MEMBERSHIP_ERRORS.invitationEmailFailed();
			}
			throw error;
		}
	}
}

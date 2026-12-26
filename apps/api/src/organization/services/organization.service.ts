/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { parseOrganizationRoles } from '@snapflow/organization-access';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import { ORGANIZATION_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { User } from '../../user/entities/user.entity';
import { ORGANIZATION_CREATION_LIMIT_PER_USER } from '../constants/organization.constants';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import {
	Invitation,
	PENDING_INVITATION_STATUS,
} from '../entities/invitation.entity';
import { Member } from '../entities/member.entity';
import { Organization } from '../entities/organization.entity';
import { OrganizationRole } from '../entities/organization-role.entity';
import { OrganizationErrorCode } from '../enums/organization-error-code.enum';
import type { OrganizationSuspensionKind } from '../enums/organization-suspension-kind.enum';
import { activeSuspensionKinds } from '../queries/organization-suspension.query';
import { organizationNotFound } from '../utils/organization-error.util';
import {
	isSuspensionActive,
	suspendedOnlyFor,
} from '../utils/organization-suspension.util';
import { PersonalOrganizationService } from './personal-organization.service';

export type CustomRoleReference =
	| Pick<OrganizationRole, 'id'>
	| Pick<OrganizationRole, 'role'>;

function holdsRole(role: string): (holder: { role: string | null }) => boolean {
	return (holder) =>
		holder.role !== null && parseOrganizationRoles(holder.role).includes(role);
}

@Injectable()
export class OrganizationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly personalOrganizations: PersonalOrganizationService
	) {}

	findOne(organizationId: string): Promise<Organization | null> {
		return this.entityManager
			.fork({ keepTransactionContext: true })
			.findOne(Organization, { id: organizationId, deletedAt: null });
	}

	async findOneOrFail(organizationId: string): Promise<Organization> {
		const organization = await this.findOne(organizationId);
		if (!organization) {
			throw new NotFoundException(organizationNotFound(organizationId));
		}
		return organization;
	}

	async assertActive(
		organizationId: string,
		openFor: readonly OrganizationSuspensionKind[] = []
	): Promise<Organization> {
		const organization = await this.findOneOrFail(organizationId);
		if (!isSuspensionActive(organization)) return organization;
		if (openFor.length > 0) {
			const manager = this.entityManager.fork({ keepTransactionContext: true });
			const active = await activeSuspensionKinds(
				manager,
				organizationId,
				await databaseNow(manager)
			);
			if (suspendedOnlyFor(active, openFor)) return organization;
		}
		throw new ForbiddenException(
			apiError(
				ORGANIZATION_ERROR.ORGANIZATION_SUSPENDED.code,
				organization.suspensionReason
					? `${ORGANIZATION_ERROR.ORGANIZATION_SUSPENDED.message} Reason: ${organization.suspensionReason}`
					: ORGANIZATION_ERROR.ORGANIZATION_SUSPENDED.message
			)
		);
	}

	findMembership(
		organizationId: string,
		userId: string
	): Promise<Member | null> {
		return this.entityManager
			.fork()
			.findOne(Member, { organizationId, userId });
	}

	findCustomRole(
		organizationId: string,
		reference: CustomRoleReference
	): Promise<OrganizationRole | null> {
		return this.entityManager
			.fork()
			.findOne(OrganizationRole, { organizationId, ...reference });
	}

	async isRoleAssigned(organizationId: string, role: string): Promise<boolean> {
		const manager = this.entityManager.fork();
		const holdsName = holdsRole(role);
		const candidates = {
			organizationId,
			role: { $like: containsPattern(role) },
		};
		const members = await manager.find(Member, candidates, {
			fields: ['role'],
		});
		if (members.some(holdsName)) return true;
		const invitations = await manager.find(
			Invitation,
			{
				...candidates,
				status: PENDING_INVITATION_STATUS,
				expiresAt: { $gt: new Date() },
			},
			{ fields: ['role'] }
		);
		return invitations.some(holdsName);
	}

	async resolveMembership(
		userId: string,
		organizationId: string | null | undefined
	): Promise<Member> {
		const membership = organizationId
			? await this.findMembership(organizationId, userId)
			: null;
		if (membership) return membership;
		const personal = await this.personalOrganizations.ensure(userId);
		const personalMembership = await this.findMembership(personal.id, userId);
		if (!personalMembership) {
			throw new NotFoundException(
				apiError(
					OrganizationErrorCode.PERSONAL_ORGANIZATION_MISSING,
					`Your personal organization could not be loaded. Sign out and sign in again; if it keeps happening, contact ${SUPPORT_EMAIL}.`
				)
			);
		}
		return personalMembership;
	}

	async resolveInitialActiveOrganizationId(userId: string): Promise<string> {
		const user = await this.entityManager
			.fork()
			.findOne(User, { id: userId }, { fields: ['lastActiveOrganizationId'] });
		return (
			await this.resolveMembership(userId, user?.lastActiveOrganizationId)
		).organizationId;
	}

	async recordLastActiveOrganization(
		userId: string,
		organizationId: string | null
	): Promise<void> {
		await this.entityManager.transactional(
			(manager) =>
				manager.nativeUpdate(
					User,
					{ id: userId },
					{ lastActiveOrganizationId: organizationId }
				),
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async hasReachedCreationLimit(userId: string): Promise<boolean> {
		return (
			(await this.entityManager
				.fork()
				.count(Organization, { createdBy: userId, deletedAt: null })) >=
			ORGANIZATION_CREATION_LIMIT_PER_USER
		);
	}

	releaseOverCreationLimit(
		userId: string,
		release: () => Promise<void>
	): Promise<boolean> {
		return this.entityManager.fork().transactional(async (manager) => {
			await lockAdvisoryKey(
				manager,
				userId,
				ORGANIZATION_CREATION_LOCK_NAMESPACE
			);
			const live = await manager.count(Organization, {
				createdBy: userId,
				deletedAt: null,
			});
			if (live <= ORGANIZATION_CREATION_LIMIT_PER_USER) return false;
			await release();
			return true;
		});
	}
}

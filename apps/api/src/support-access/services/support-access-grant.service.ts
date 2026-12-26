/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { ORGANIZATION_ROLE } from '@snapflow/organization-access';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../../audit/constants/audit-principal.constants';
import { AuditService } from '../../audit/services/audit.service';
import {
	isImpersonatedSession,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Organization } from '../../organization/entities/organization.entity';
import { organizationNotFound } from '../../organization/utils/organization-error.util';
import { User } from '../../user/entities/user.entity';
import {
	type OpenSupportAccessGrantDto,
	type RequestEmergencySupportAccessDto,
	type SupportAccessGrantDto,
	toSupportAccessGrantDto,
} from '../dto/support-access-grant.dto';
import { SupportAccessGrant } from '../entities/support-access-grant.entity';
import { SupportAccessGrantKind } from '../enums/support-access-grant-kind.enum';
import { SUPPORT_ACCESS_ERRORS } from '../exceptions/support-access.exception';
import {
	grantActorIds,
	supportAccessExpiry,
} from '../utils/support-access-grant.util';

@Injectable()
export class SupportAccessGrantService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly audit: AuditService
	) {}

	async listForOrganization(
		organizationId: string
	): Promise<SupportAccessGrantDto[]> {
		const now = await databaseNow(this.entityManager);
		const grants = await this.list(
			{
				organizationId,
				$or: [
					{ kind: SupportAccessGrantKind.CUSTOMER },
					{
						kind: SupportAccessGrantKind.EMERGENCY,
						approvedAt: { $ne: null },
						noticeWithheld: false,
						notifyAfter: { $lte: now },
					},
				],
			},
			now
		);
		return grants.map(withoutStaffIdentity);
	}

	async listForAdmin(organizationId: string): Promise<SupportAccessGrantDto[]> {
		await this.assertOrganizationExists(organizationId);
		return this.list({ organizationId }, await databaseNow(this.entityManager));
	}

	async open(
		authContext: OrganizationAuthContext,
		{ reason, durationHours }: OpenSupportAccessGrantDto
	): Promise<SupportAccessGrantDto> {
		assertOwnerInPerson(authContext);
		const now = await databaseNow(this.entityManager);
		const grant = this.entityManager.create(SupportAccessGrant, {
			organizationId: authContext.organizationId,
			kind: SupportAccessGrantKind.CUSTOMER,
			reason,
			grantedBy: authContext.userId,
			expiresAt: supportAccessExpiry(now, durationHours),
		});
		await this.entityManager.flush();
		return this.toDto(grant, now);
	}

	revoke(
		authContext: OrganizationAuthContext,
		grantId: string
	): Promise<SupportAccessGrantDto> {
		assertOwnerInPerson(authContext);
		return this.revokeGrant(
			{
				id: grantId,
				organizationId: authContext.organizationId,
				kind: SupportAccessGrantKind.CUSTOMER,
			},
			authContext.userId
		);
	}

	async requestEmergency(
		authContext: OrganizationAuthContext,
		organizationId: string,
		{ reason, durationHours, noticeWithheld }: RequestEmergencySupportAccessDto
	): Promise<SupportAccessGrantDto> {
		await this.assertOrganizationExists(organizationId);
		const now = await databaseNow(this.entityManager);
		const expiresAt = supportAccessExpiry(now, durationHours);
		const grant = await this.entityManager.transactional(
			async (transaction) => {
				const requested = transaction.create(SupportAccessGrant, {
					organizationId,
					kind: SupportAccessGrantKind.EMERGENCY,
					reason,
					requestedBy: authContext.userId,
					expiresAt,
					notifyAfter: expiresAt,
					noticeWithheld,
				});
				await transaction.flush();
				this.stageStaffAudit(
					transaction,
					authContext,
					AuditAction.CREATE,
					requested
				);
				return requested;
			}
		);
		return this.toDto(grant, now);
	}

	async approveEmergency(
		authContext: OrganizationAuthContext,
		grantId: string
	): Promise<SupportAccessGrantDto> {
		const grant = await this.findGrant({
			id: grantId,
			kind: SupportAccessGrantKind.EMERGENCY,
		});
		if (grant.requestedBy === authContext.userId) {
			throw SUPPORT_ACCESS_ERRORS.selfApproval();
		}
		const now = await databaseNow(this.entityManager);
		await this.entityManager.transactional(async (transaction) => {
			const approved = await transaction.nativeUpdate(
				SupportAccessGrant,
				{
					id: grant.id,
					approvedAt: null,
					revokedAt: null,
					expiresAt: { $gt: now },
				},
				{ approvedAt: now, approvedBy: authContext.userId }
			);
			if (approved === 0) throw SUPPORT_ACCESS_ERRORS.notPending();
			this.stageStaffAudit(
				transaction,
				authContext,
				AuditAction.APPROVE_SUPPORT_ACCESS,
				grant
			);
		});
		await this.entityManager.refresh(grant);
		return this.toDto(grant, now);
	}

	revokeEmergency(
		authContext: OrganizationAuthContext,
		grantId: string
	): Promise<SupportAccessGrantDto> {
		return this.revokeGrant(
			{ id: grantId, kind: SupportAccessGrantKind.EMERGENCY },
			authContext.userId,
			(transaction, revoked) =>
				this.stageStaffAudit(
					transaction,
					authContext,
					AuditAction.REVOKE_SUPPORT_ACCESS,
					revoked
				)
		);
	}

	private async revokeGrant(
		where: FilterQuery<SupportAccessGrant>,
		revokedBy: string,
		stageAudit?: (transaction: EntityManager, grant: SupportAccessGrant) => void
	): Promise<SupportAccessGrantDto> {
		const grant = await this.findGrant(where);
		const now = await databaseNow(this.entityManager);
		await this.entityManager.transactional(async (transaction) => {
			const revoked = await transaction.nativeUpdate(
				SupportAccessGrant,
				{ id: grant.id, revokedAt: null, expiresAt: { $gt: now } },
				{ revokedAt: now, revokedBy }
			);
			if (revoked === 0) throw SUPPORT_ACCESS_ERRORS.notActive();
			stageAudit?.(transaction, grant);
		});
		await this.entityManager.refresh(grant);
		return this.toDto(grant, now);
	}

	private stageStaffAudit(
		transaction: EntityManager,
		authContext: OrganizationAuthContext,
		action: AuditAction,
		grant: SupportAccessGrant
	): void {
		this.audit.stageCompletedLog(transaction, {
			actorType: AUDIT_ACTOR_TYPE.HUMAN,
			actorId: authContext.userId,
			actorDisplayName: authContext.principal.displayName,
			actorEmail: authContext.email,
			credentialType: AUDIT_CREDENTIAL_TYPE.SESSION,
			credentialId: authContext.credential.id,
			userId: authContext.userId,
			action,
			targetType: AuditTarget.SUPPORT_ACCESS_GRANT,
			targetId: grant.id,
			statusCode: HttpStatus.OK,
			metadata: {
				organizationId: grant.organizationId,
				reason: grant.reason,
				noticeWithheld: grant.noticeWithheld,
			},
		});
	}

	private async findGrant(
		where: FilterQuery<SupportAccessGrant>
	): Promise<SupportAccessGrant> {
		const grant = await this.entityManager.findOne(SupportAccessGrant, where);
		if (!grant) throw SUPPORT_ACCESS_ERRORS.notFound();
		return grant;
	}

	private async list(
		where: FilterQuery<SupportAccessGrant>,
		now: Date
	): Promise<SupportAccessGrantDto[]> {
		const grants = await this.entityManager.find(SupportAccessGrant, where, {
			orderBy: { createdAt: 'desc' },
		});
		const names = await this.actorNames(grants);
		return grants.map((grant) => toSupportAccessGrantDto(grant, names, now));
	}

	private async toDto(
		grant: SupportAccessGrant,
		now: Date
	): Promise<SupportAccessGrantDto> {
		return toSupportAccessGrantDto(grant, await this.actorNames([grant]), now);
	}

	private async actorNames(
		grants: readonly SupportAccessGrant[]
	): Promise<ReadonlyMap<string, string>> {
		const ids = grantActorIds(grants);
		if (ids.length === 0) return new Map();
		const users = await this.entityManager.find(
			User,
			{ id: { $in: ids } },
			{ fields: ['name', 'email'] }
		);
		return new Map(users.map((user) => [user.id, user.name || user.email]));
	}

	private async assertOrganizationExists(
		organizationId: string
	): Promise<void> {
		const found = await this.entityManager.count(Organization, {
			id: organizationId,
		});
		if (found === 0) {
			throw new NotFoundException(organizationNotFound(organizationId));
		}
	}
}

function withoutStaffIdentity(
	grant: SupportAccessGrantDto
): SupportAccessGrantDto {
	return grant.kind === SupportAccessGrantKind.EMERGENCY
		? { ...grant, requestedBy: null, approvedBy: null, revokedBy: null }
		: grant;
}

function assertOwnerInPerson(authContext: OrganizationAuthContext): void {
	if (isImpersonatedSession(authContext.credential)) {
		throw SUPPORT_ACCESS_ERRORS.staffSession();
	}
	if (!authContext.memberRoles.includes(ORGANIZATION_ROLE.OWNER)) {
		throw SUPPORT_ACCESS_ERRORS.ownerRequired();
	}
}

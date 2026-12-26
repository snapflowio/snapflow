/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { AbuseAppeal } from '../../abuse/entities/abuse-appeal.entity';
import { AbuseReport } from '../../abuse/entities/abuse-report.entity';
import { AccountClosure } from '../../account-closure/entities/account-closure.entity';
import { LegalAcceptance } from '../../legal/entities/legal-acceptance.entity';
import { Invitation } from '../../organization/entities/invitation.entity';
import { Member } from '../../organization/entities/member.entity';
import { MemberAccess } from '../../organization/entities/member-access.entity';
import { OrganizationQuotaIncreaseRequest } from '../../organization/entities/organization-quota-increase-request.entity';
import { SanctionsAppeal } from '../../settlement/entities/sanctions/sanctions-appeal.entity';
import { TemplateBookmark } from '../../template/entities/template-bookmark.entity';
import { exportRow, exportRows } from './export-rows.util';

export async function exportAccountRecords(
	manager: EntityManager,
	userId: string,
	email: string
) {
	const memberIds = (
		await manager.find(Member, { userId }, { fields: ['id'] })
	).map(({ id }) => id);
	return {
		accountClosure: await exportRow(manager, AccountClosure, { userId }, [
			'contractEndedAt',
			'exportUntil',
			'scheduledAt',
			'expiresAt',
			'destinationAddress',
		]),
		sanctionsAppealsFiled: exportRows(
			manager,
			SanctionsAppeal,
			{ submittedByUserId: userId },
			['caseId', 'text', 'submittedAt', 'decision', 'decidedAt']
		),
		invitationsReceived: exportRows(manager, Invitation, { email }, [
			'organizationId',
			'role',
			'status',
			'expiresAt',
			'createdAt',
		]),
		projectAccess: exportRows(
			manager,
			MemberAccess,
			{ memberId: { $in: memberIds } },
			['memberId', 'projectId', 'environmentIds', 'serviceIds', 'createdAt']
		),
		legalAcceptances: exportRows(manager, LegalAcceptance, { userId }, [
			'kind',
			'organizationId',
			'version',
			'textSha256',
			'acceptedAt',
			'ipAddress',
			'userAgent',
			'method',
		]),
		templateBookmarks: exportRows(manager, TemplateBookmark, { userId }, [
			'templateId',
			'createdAt',
		]),
		quotaRequests: exportRows(
			manager,
			OrganizationQuotaIncreaseRequest,
			{ requestedBy: userId },
			[
				'organizationId',
				'requestedCpu',
				'requestedMemory',
				'requestedDisk',
				'requestedGpu',
				'useCase',
				'status',
				'decisionReason',
				'reviewedAt',
				'createdAt',
			]
		),
		abuseAppealsFiled: exportRows(
			manager,
			AbuseAppeal,
			{ submittedBy: userId },
			[
				'abuseCaseId',
				'organizationId',
				'text',
				'submittedAt',
				'decision',
				'decidedAt',
				'decisionReason',
			]
		),
		abuseReportsFiled: exportRows(
			manager,
			AbuseReport,
			{ reporterUserId: userId },
			[
				'id',
				'category',
				'url',
				'hostname',
				'description',
				'reporterName',
				'reporterEmail',
				'dmca',
				'status',
				'decidedAt',
				'counterNotice',
				'counterNoticeReceivedAt',
				'createdAt',
			]
		),
	};
}

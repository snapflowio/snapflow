/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { HttpStatus, Injectable } from '@nestjs/common';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../../audit/constants/audit-principal.constants';
import { AuditService } from '../../audit/services/audit.service';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { EMAIL_CATEGORY } from '../../infra/email/constants/email.constants';
import { deliverNotice } from '../../notification/utils/notice-delivery.util';
import { noticeKey } from '../../notification/utils/notice-outbox.util';
import { User } from '../../user/entities/user.entity';
import {
	SUPPORT_ACCESS_NOTICE_KEY_PREFIX,
	SUPPORT_ACCESS_NOTICE_ROLES,
	SUPPORT_ACCESS_UNKNOWN_MEMBER_NAME,
	SupportAccessEvents,
} from '../constants/support-access.constants';
import { SupportAccessGrant } from '../entities/support-access-grant.entity';
import type { SupportAccessSessionStartedEvent } from '../events/support-access-session-started.event';
import { supportAccessNoticeCopy } from '../utils/support-access-notice-copy.util';

@Injectable()
export class SupportAccessNoticeListener {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly audit: AuditService
	) {}

	@OnAsyncEvent({ event: SupportAccessEvents.SESSION_STARTED })
	@IsolatedEntityManagerContext()
	async handleSessionStarted(
		event: SupportAccessSessionStartedEvent
	): Promise<void> {
		const grant = await this.entityManager.findOne(
			SupportAccessGrant,
			{ id: event.grantId, organizationId: event.organizationId },
			{ fields: ['kind', 'reason', 'noticeWithheld'] }
		);
		if (!grant || grant.noticeWithheld) return;
		const users = await this.entityManager.find(
			User,
			{ id: { $in: [event.staffUserId, event.targetUserId] } },
			{ fields: ['name', 'email'] }
		);
		const staff = users.find(({ id }) => id === event.staffUserId);
		const member = users.find(({ id }) => id === event.targetUserId);
		const startedAt = new Date(event.startedAt);
		await deliverNotice(this.entityManager, {
			organizationId: event.organizationId,
			noticeId: noticeKey(
				SUPPORT_ACCESS_NOTICE_KEY_PREFIX,
				event.sessionId,
				event.organizationId
			),
			audience: { roles: SUPPORT_ACCESS_NOTICE_ROLES },
			email: (organizationName) => ({
				category: EMAIL_CATEGORY.SUPPORT_ACCESS_NOTICE,
				...supportAccessNoticeCopy({
					organizationName,
					memberName:
						member?.name || member?.email || SUPPORT_ACCESS_UNKNOWN_MEMBER_NAME,
					reason: grant.reason,
					kind: grant.kind,
					startedAt,
				}),
			}),
			publishElsewhere: async (transaction) => {
				this.audit.stageCompletedLog(transaction, {
					actorType: AUDIT_ACTOR_TYPE.HUMAN,
					actorId: event.staffUserId,
					actorDisplayName: staff?.name,
					actorEmail: staff?.email,
					credentialType: AUDIT_CREDENTIAL_TYPE.SESSION,
					credentialId: event.sessionId,
					impersonatedBy: event.staffUserId,
					organizationId: event.organizationId,
					staffAction: true,
					userId: event.targetUserId,
					action: AuditAction.IMPERSONATE,
					targetType: AuditTarget.USER,
					targetId: event.targetUserId,
					statusCode: HttpStatus.OK,
					metadata: {
						reason: grant.reason,
						grantId: grant.id,
						grantKind: grant.kind,
						startedAt: event.startedAt,
					},
				});
			},
		});
	}
}

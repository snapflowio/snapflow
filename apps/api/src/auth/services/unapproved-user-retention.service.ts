/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import { addDays } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	enqueueUserAccessNotice,
	noticeKey,
} from '../../notification/utils/notice-outbox.util';
import {
	UserAccessNoticeEvents,
	type UserAccessNoticeKind,
} from '../../user/constants/user-access.constants';
import { User } from '../../user/entities/user.entity';
import { UserAccessStatus } from '../../user/enums/user-access-status.enum';
import { UserAccessNoticeEvent } from '../../user/events/user-access-notice.event';
import { UNAPPROVED_USER_RETENTION } from '../constants/unapproved-user-retention.constants';
import { pendingUsersToRemind } from '../queries/pending-user-reminder.query';
import { AccountRemovalService } from './account-removal.service';

const PENDING_REMINDER_NOTICE =
	'PENDING_REMINDER' satisfies UserAccessNoticeKind;

@Injectable()
export class UnapprovedUserRetentionService {
	private readonly logger = new Logger(UnapprovedUserRetentionService.name);

	private readonly pendingDays: number;

	private readonly rejectedDays: number;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly accounts: AccountRemovalService,
		config: TypedConfigService
	) {
		this.pendingDays = config.get('retention.pendingUserDays');
		this.rejectedDays = config.get('retention.rejectedUserDays');
	}

	async prune(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		await this.remindPending(manager, now);
		const users = await manager.find(
			User,
			{
				$or: [
					{
						accessStatus: UserAccessStatus.PENDING,
						createdAt: { $lt: addDays(now, -this.pendingDays) },
					},
					{
						accessStatus: UserAccessStatus.REJECTED,
						accessDecidedAt: { $lt: addDays(now, -this.rejectedDays) },
					},
				],
			},
			{
				fields: ['id', 'accessStatus'],
				limit: UNAPPROVED_USER_RETENTION.BATCH_SIZE,
			}
		);
		const failures: Error[] = [];
		for (const { id, accessStatus } of users) {
			try {
				if (await this.accounts.removeIfUnblocked(id, null)) {
					this.logger.log(`Deleted ${accessStatus} account ${id}`);
				}
			} catch (error) {
				failures.push(
					new Error(
						`The ${accessStatus} account ${id} could not be deleted: ${errorMessage(error)}`,
						{ cause: error }
					)
				);
			}
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Deleting ${failures.length} unapproved accounts failed`
			);
		}
	}

	private async remindPending(
		manager: EntityManager,
		now: Date
	): Promise<void> {
		const userIds = await pendingUsersToRemind(manager, {
			signedUpBefore: addDays(
				now,
				UNAPPROVED_USER_RETENTION.PENDING_REMINDER_LEAD_DAYS - this.pendingDays
			),
			reminderKeyPrefix: noticeKey(
				UserAccessNoticeEvents.NOTICE,
				PENDING_REMINDER_NOTICE,
				''
			),
			limit: UNAPPROVED_USER_RETENTION.BATCH_SIZE,
		});
		for (const userId of userIds) {
			await enqueueUserAccessNotice(
				manager,
				new UserAccessNoticeEvent(userId, PENDING_REMINDER_NOTICE)
			);
		}
	}
}

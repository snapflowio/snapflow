/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { accountDeletionForfeitMax } from '../../auth/better-auth/account/account-deletion';
import {
	ACCOUNT_DELETION_EMAIL,
	SCHEDULED_ACCOUNT_DELETION,
} from '../../auth/constants/account-deletion.constants';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	ACCOUNT_NOTICE_FOOTER,
	EMAIL_CATEGORY,
} from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import { LEGAL_EMAIL_DATE_FORMAT } from '../../legal/constants/consumer-declaration.constants';
import { AccountClosureEvents } from '../constants/account-closure.constants';
import type { AccountDeletedNoticeEvent } from '../events/account-deleted-notice.event';
import type { AccountDeletionScheduledNoticeEvent } from '../events/account-deletion-scheduled-notice.event';
import { usd } from '../utils/account-closure-format.util';

@Injectable()
export class AccountClosureNoticeListener {
	constructor(
		private readonly email: EmailService,
		private readonly config: TypedConfigService
	) {}

	@OnAsyncEvent({ event: AccountClosureEvents.SCHEDULED_NOTICE })
	async handleScheduled({
		userId,
		email,
		scheduledAt,
		expiresAt,
		destinationAddress,
	}: AccountDeletionScheduledNoticeEvent): Promise<void> {
		const forfeitMax = accountDeletionForfeitMax(this.config);
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.ACCOUNT_NOTICE,
			noticeId: `${SCHEDULED_ACCOUNT_DELETION.SCHEDULED_NOTICE_KEY}/${userId}/${new Date(scheduledAt).getTime()}`,
			recipient: email,
			subject: ACCOUNT_DELETION_EMAIL.SCHEDULED_SUBJECT,
			heading: ACCOUNT_DELETION_EMAIL.SCHEDULED_SUBJECT,
			paragraphs: [
				`On ${LEGAL_EMAIL_DATE_FORMAT.format(new Date(scheduledAt))} you asked to withdraw everything from the Snapflow account ${email} to ${destinationAddress} and then delete the account.`,
				'Escrow withdrawals unlock after the withdrawal delay. Once yours unlocks, approve sending it to that wallet from Billing.',
				`Snapflow deletes the account as soon as no more than ${usd(forfeitMax)} is left in it and emails you when it is done. Anything left below that, such as rounding from fees, is given up.`,
				`You can cancel the deletion in Settings until then. If the withdrawal is not finished by ${LEGAL_EMAIL_DATE_FORMAT.format(new Date(expiresAt))}, the request expires and nothing is deleted.`,
			],
			note: ACCOUNT_DELETION_EMAIL.SCHEDULED_NOTE,
			footerNote: ACCOUNT_NOTICE_FOOTER,
			action: {
				label: ACCOUNT_DELETION_EMAIL.SCHEDULED_ACTION,
				url: `${this.config.getOrThrow('dashboardUrl')}${SCHEDULED_ACCOUNT_DELETION.SETTINGS_PATH}`,
			},
		});
	}

	@OnAsyncEvent({ event: AccountClosureEvents.DELETED_NOTICE })
	async handleDeleted({
		userId,
		email,
		forfeitMicroUsd,
		forfeitAcceptedAt,
	}: AccountDeletedNoticeEvent): Promise<void> {
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.ACCOUNT_NOTICE,
			noticeId: `${SCHEDULED_ACCOUNT_DELETION.DELETED_NOTICE_KEY}/${userId}`,
			recipient: email,
			subject: ACCOUNT_DELETION_EMAIL.DELETED_SUBJECT,
			heading: ACCOUNT_DELETION_EMAIL.DELETED_SUBJECT,
			paragraphs: [
				`The Snapflow account ${email} and the personal organization it owned are deleted.`,
				...(forfeitMicroUsd && forfeitAcceptedAt
					? [
							`The ${usd(MicroUsd.parse(forfeitMicroUsd))} left in the account was given up, as you agreed on ${LEGAL_EMAIL_DATE_FORMAT.format(new Date(forfeitAcceptedAt))}.`,
						]
					: []),
			],
			note: ACCOUNT_DELETION_EMAIL.DELETED_NOTE,
			footerNote: ACCOUNT_NOTICE_FOOTER,
			action: null,
		});
	}
}

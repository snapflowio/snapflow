/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { NOTIFICATION_CHANNEL_LIMITS } from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import { NotificationChannelType } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import type { NotificationChannelConfigOf } from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import { chunks } from '../../common/utils/array-chunks.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { DELIVERY_EMAIL_MAXIMUM_ATTEMPTS } from '../../delivery/constants/delivery.constants';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { PermanentDeliveryError } from '../../delivery/exceptions/permanent-delivery.exception';
import type {
	DeliveryRequest,
	DeliveryResult,
	DeliverySender,
} from '../../delivery/types/delivery.types';
import {
	DELIVERED,
	httpDeliveryResult,
} from '../../delivery/utils/delivery-outcome.util';
import { emailLeaseSeconds } from '../../delivery/utils/email-lease.util';
import {
	CHANNEL_NOTIFICATION_FOOTER,
	EMAIL_CATEGORY,
} from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import { OutboxHttpClientService } from '../../infra/outbox/services/outbox-http-client.service';
import {
	NOTIFICATION_CONCURRENT_EMAILS,
	NOTIFICATION_HEADER,
	NOTIFICATION_PERMANENT_STATUSES,
	NOTIFICATION_USER_AGENT,
} from '../constants/notification-channel.constants';
import { NOTIFICATION_FIELD } from '../constants/notification-copy.constants';
import { NotificationChannel } from '../entities/notification-channel.entity';
import { NotificationDeliveryError } from '../exceptions/notification-delivery.exception';
import { verifiedMemberEmails } from '../queries/verified-member-email.query';
import type { NotificationContent } from '../types/notification-content.types';
import { formatDateTime } from '../utils/content/content-format.util';
import { notificationContent } from '../utils/content/notification-content.util';
import { channelRequest } from '../utils/render/channel-request.util';
import { heading } from '../utils/render/render-request.util';
import { NotificationChannelCipher } from './notification-channel-cipher.service';

const NO_VERIFIED_RECIPIENTS =
	'None of the recipients is a verified email of a member of the organization';

export interface NotificationSend {
	manager: EntityManager;
	channel: NotificationChannel;
	content: NotificationContent;
	idempotencyKey: string;
}

@Injectable()
export class NotificationSenderService
	implements DeliverySender<DeliveryKind.CHANNEL>
{
	readonly kind = DeliveryKind.CHANNEL;
	readonly maximumAttempts = DELIVERY_EMAIL_MAXIMUM_ATTEMPTS;
	readonly leaseSeconds: number;
	private readonly dashboardUrl: string | undefined;

	constructor(
		private readonly cipher: NotificationChannelCipher,
		private readonly http: OutboxHttpClientService,
		private readonly email: EmailService,
		config: TypedConfigService
	) {
		this.leaseSeconds = Math.max(
			http.leaseSeconds,
			emailLeaseSeconds(
				config.get('email')?.requestTimeoutMilliseconds,
				Math.ceil(
					NOTIFICATION_CHANNEL_LIMITS.EMAIL_RECIPIENTS_MAX /
						NOTIFICATION_CONCURRENT_EMAILS
				)
			)
		);
		this.dashboardUrl = config.get('dashboardUrl');
	}

	async send({
		manager,
		message: { organizationId, payload, createdAt },
		targetId,
		idempotencyKey,
	}: DeliveryRequest<DeliveryKind.CHANNEL>): Promise<DeliveryResult> {
		return this.sendContent({
			manager,
			channel: await manager.findOneOrFail(NotificationChannel, {
				id: targetId,
			}),
			content: notificationContent(payload, createdAt, {
				dashboardUrl: this.dashboardUrl,
				organizationId,
			}),
			idempotencyKey,
		});
	}

	async sendContent(send: NotificationSend): Promise<DeliveryResult> {
		const config = this.cipher.open(send.channel);
		if (config.type === NotificationChannelType.EMAIL) {
			return this.sendEmail(send, config);
		}
		const { url, headers, body } = channelRequest(config, send.content);
		return httpDeliveryResult(
			await this.http.post(
				url,
				{
					[NOTIFICATION_HEADER.USER_AGENT]: NOTIFICATION_USER_AGENT,
					...headers,
				},
				body
			),
			NOTIFICATION_PERMANENT_STATUSES
		);
	}

	private async sendEmail(
		{ manager, channel, content, idempotencyKey }: NotificationSend,
		config: NotificationChannelConfigOf<NotificationChannelType.EMAIL>
	): Promise<DeliveryResult> {
		const recipients = await verifiedMemberEmails(
			manager,
			channel.organizationId,
			config.toAddresses
		);
		if (recipients.length === 0) {
			throw new PermanentDeliveryError(NO_VERIFIED_RECIPIENTS);
		}
		const paragraphs = [
			content.summary,
			...content.fields.map((field) => `${field.name}: ${field.value}`),
			`${NOTIFICATION_FIELD.DATE}: ${formatDateTime(content.occurredAt)}`,
		];
		const failures: unknown[] = [];
		for (const group of chunks(recipients, NOTIFICATION_CONCURRENT_EMAILS)) {
			const results = await Promise.allSettled(
				group.map((recipient) =>
					this.email.sendNotice({
						category: EMAIL_CATEGORY.CHANNEL_NOTIFICATION,
						noticeId: idempotencyKey,
						recipient,
						subject: content.emailSubject,
						heading: heading(content),
						paragraphs,
						note: content.errorMessage ?? content.footer,
						action: content.link,
						footerNote: CHANNEL_NOTIFICATION_FOOTER,
					})
				)
			);
			failures.push(
				...results.flatMap((result) =>
					result.status === 'rejected' ? [result.reason] : []
				)
			);
		}
		if (failures.length > 0) {
			throw new NotificationDeliveryError(
				`${failures.length} of ${recipients.length} emails could not be sent: ${errorMessage(failures[0])}`
			);
		}
		return DELIVERED;
	}
}

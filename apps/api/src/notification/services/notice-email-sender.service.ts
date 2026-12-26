/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { DELIVERY_EMAIL_MAXIMUM_ATTEMPTS } from '../../delivery/constants/delivery.constants';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { PermanentDeliveryError } from '../../delivery/exceptions/permanent-delivery.exception';
import type {
	DeliveryRequest,
	DeliveryResult,
	DeliverySender,
} from '../../delivery/types/delivery.types';
import { DELIVERED } from '../../delivery/utils/delivery-outcome.util';
import { emailLeaseSeconds } from '../../delivery/utils/email-lease.util';
import { EMAIL_CATEGORY } from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import { memberEmail } from '../queries/notice-recipients.query';
import { noticeUrl } from '../utils/notice-format.util';

const FORMER_MEMBER_ERROR =
	'The recipient is no longer a member of the organization';

@Injectable()
export class NoticeEmailSender implements DeliverySender<DeliveryKind.EMAIL> {
	readonly kind = DeliveryKind.EMAIL;
	readonly maximumAttempts = DELIVERY_EMAIL_MAXIMUM_ATTEMPTS;
	readonly leaseSeconds: number;
	private readonly dashboardUrl: string | undefined;

	constructor(
		private readonly email: EmailService,
		config: TypedConfigService
	) {
		this.leaseSeconds = emailLeaseSeconds(
			config.get('email')?.requestTimeoutMilliseconds
		);
		this.dashboardUrl = config.get('dashboardUrl');
	}

	async send({
		manager,
		message: { organizationId, payload },
		targetId,
		idempotencyKey,
	}: DeliveryRequest<DeliveryKind.EMAIL>): Promise<DeliveryResult> {
		const recipient = await memberEmail(manager, organizationId, targetId);
		if (!recipient) throw new PermanentDeliveryError(FORMER_MEMBER_ERROR);
		if (payload.category === EMAIL_CATEGORY.PRICE_INCREASE) {
			const { category, effectiveAt, ...prices } = payload;
			await this.email.sendPriceIncrease({
				...prices,
				noticeId: idempotencyKey,
				recipient,
				effectiveAt: new Date(effectiveAt),
			});
			return DELIVERED;
		}
		const { action, ...copy } = payload;
		await this.email.sendNotice({
			...copy,
			noticeId: idempotencyKey,
			recipient,
			action: this.dashboardUrl
				? {
						label: action.label,
						url: noticeUrl(this.dashboardUrl, organizationId, action),
					}
				: null,
		});
		return DELIVERED;
	}
}

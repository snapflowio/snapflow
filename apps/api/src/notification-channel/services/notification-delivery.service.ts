/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import type { CursorPageQuery } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { toDeliveryAttemptDto } from '../../delivery/dto/delivery.dto';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { DeliveryLogService } from '../../delivery/services/delivery-log.service';
import type { DeliveryTargetReference } from '../../delivery/types/delivery.types';
import {
	type NotificationDeliveryAttemptDto,
	type NotificationDeliveryDto,
	toNotificationDeliveryDto,
} from '../dto/notification-delivery.dto';
import { NOTIFICATION_CHANNEL_ERRORS } from '../exceptions/notification-channel.exception';
import type { NotificationContext } from '../types/notification-content.types';
import { NotificationChannelService } from './notification-channel.service';

@Injectable()
export class NotificationDeliveryService {
	private readonly dashboardUrl: string | undefined;

	constructor(
		private readonly channels: NotificationChannelService,
		private readonly deliveries: DeliveryLogService,
		config: TypedConfigService
	) {
		this.dashboardUrl = config.get('dashboardUrl');
	}

	async list(
		organizationId: string,
		channelId: string,
		query: CursorPageQuery
	): Promise<CursorPage<NotificationDeliveryDto>> {
		await this.channels.require(organizationId, channelId);
		const page = await this.deliveries.list(
			channelReference(organizationId, channelId),
			query
		);
		const context = this.contextOf(organizationId);
		return {
			...page,
			items: page.items.map((record) =>
				toNotificationDeliveryDto(record, context)
			),
		};
	}

	async attempts(
		organizationId: string,
		channelId: string,
		deliveryId: string
	): Promise<NotificationDeliveryAttemptDto[]> {
		const attempts = await this.deliveries.attempts(
			channelReference(organizationId, channelId),
			deliveryId
		);
		if (!attempts) throw NOTIFICATION_CHANNEL_ERRORS.deliveryNotFound();
		return attempts.map(toDeliveryAttemptDto);
	}

	async resend(
		organizationId: string,
		channelId: string,
		deliveryId: string
	): Promise<NotificationDeliveryDto> {
		const resend = await this.deliveries.resend(
			channelReference(organizationId, channelId),
			deliveryId
		);
		switch (resend.outcome) {
			case 'queued':
				return toNotificationDeliveryDto(
					resend.record,
					this.contextOf(organizationId)
				);
			case 'not_found':
				throw NOTIFICATION_CHANNEL_ERRORS.deliveryNotFound();
			case 'in_flight':
				throw NOTIFICATION_CHANNEL_ERRORS.deliveryInFlight();
		}
	}

	private contextOf(organizationId: string): NotificationContext {
		return { dashboardUrl: this.dashboardUrl, organizationId };
	}
}

function channelReference(
	organizationId: string,
	channelId: string
): DeliveryTargetReference<DeliveryKind.CHANNEL> {
	return { kind: DeliveryKind.CHANNEL, organizationId, id: channelId };
}

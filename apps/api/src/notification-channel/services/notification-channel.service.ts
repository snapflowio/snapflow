/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { OrganizationPermissions } from '@snapflow/organization-access';
import { NOTIFICATION_CHANNEL_LIMITS } from '@snapflow/schemas/notification-channel/constants/notification-channel.constants';
import { NotificationChannelType } from '@snapflow/schemas/notification-channel/enums/notification-channel-type.enum';
import type { NotificationChannelConfig } from '@snapflow/schemas/notification-channel/schemas/notification-channel-config.schema';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import { NOTIFICATION_CHANNEL_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { withoutUndefined } from '../../common/utils/defined-fields.util';
import {
	deliveryFailureReason,
	failedDeliveryResult,
} from '../../delivery/utils/delivery-outcome.util';
import {
	clearDeliveryTargetFailure,
	setDeliveryTargetEnabled,
} from '../../delivery/utils/delivery-target.util';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OutboundDestinationError } from '../../infra/outbound/exceptions/outbound-destination.exception';
import { OutboxHttpClientService } from '../../infra/outbox/services/outbox-http-client.service';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type CreateNotificationChannelDto,
	type NotificationChannelDto,
	toNotificationChannelDto,
	type UpdateNotificationChannelDto,
} from '../dto/notification-channel.dto';
import { NotificationChannel } from '../entities/notification-channel.entity';
import { NOTIFICATION_CHANNEL_ERRORS } from '../exceptions/notification-channel.exception';
import { verifiedMemberEmails } from '../queries/verified-member-email.query';
import { testContent } from '../utils/content/alert-content.util';
import { channelDestinations } from '../utils/render/channel-request.util';
import { NotificationChannelCipher } from './notification-channel-cipher.service';
import { NotificationSenderService } from './notification-sender.service';

const NOTIFICATIONS_WRITE: OrganizationPermissions = {
	notifications: ['write'],
};

@Injectable()
export class NotificationChannelService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: NotificationChannelCipher,
		private readonly http: OutboxHttpClientService,
		private readonly sender: NotificationSenderService,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly memberAccess: MemberAccessService
	) {}

	async list(
		context: OrganizationAuthContext
	): Promise<NotificationChannelDto[]> {
		const { organizationId } = context;
		const channels = await this.entityManager.find(
			NotificationChannel,
			{ organizationId },
			{ orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC } }
		);
		const [granted, scope] = await Promise.all([
			this.organizationAccess.grantsAllToContext(context, NOTIFICATIONS_WRITE),
			this.memberAccess.scopeOf(context),
		]);
		const writable = granted && scope.unrestricted;
		return channels.map((channel) =>
			writable ? this.toDto(channel) : toNotificationChannelDto(channel, null)
		);
	}

	async create(
		organizationId: string,
		input: CreateNotificationChannelDto
	): Promise<NotificationChannelDto> {
		const { name, channel: config, ...toggles } = input;
		await this.validate(organizationId, config);
		const id = randomUUID();
		return this.entityManager.transactional(async (manager) => {
			await lockAdvisoryKey(
				manager,
				organizationId,
				NOTIFICATION_CHANNEL_CREATION_LOCK_NAMESPACE
			);
			const count = await manager.count(NotificationChannel, {
				organizationId,
			});
			if (count >= NOTIFICATION_CHANNEL_LIMITS.MAXIMUM_PER_ORGANIZATION) {
				throw NOTIFICATION_CHANNEL_ERRORS.limitReached();
			}
			const channel = manager.create(NotificationChannel, {
				id,
				organizationId,
				name,
				type: config.type,
				encryptedConfig: this.cipher.seal({ id, organizationId }, config),
				...withoutUndefined(toggles),
			});
			await manager.flush();
			return toNotificationChannelDto(channel, config);
		});
	}

	async update(
		organizationId: string,
		channelId: string,
		input: UpdateNotificationChannelDto
	): Promise<NotificationChannelDto> {
		const channel = await this.require(organizationId, channelId);
		const { name, channel: config, enabled, ...toggles } = input;
		if (config) {
			if (config.type !== channel.type) {
				throw NOTIFICATION_CHANNEL_ERRORS.typeImmutable();
			}
			await this.validate(organizationId, config);
			channel.encryptedConfig = this.cipher.seal(channel, config);
			clearDeliveryTargetFailure(channel);
		}
		if (enabled !== undefined) {
			setDeliveryTargetEnabled(
				channel,
				enabled,
				await databaseNow(this.entityManager)
			);
		}
		if (name !== undefined) channel.name = name;
		this.entityManager.assign(channel, withoutUndefined(toggles));
		await this.entityManager.flush();
		return this.toDto(channel);
	}

	async remove(organizationId: string, channelId: string): Promise<void> {
		const channel = await this.require(organizationId, channelId);
		await this.entityManager.remove(channel).flush();
	}

	async test(organizationId: string, channelId: string): Promise<void> {
		const channel = await this.require(organizationId, channelId);
		const now = await databaseNow(this.entityManager);
		const result = await this.sender
			.sendContent({
				manager: this.entityManager,
				channel,
				content: testContent(now),
				idempotencyKey: randomUUID(),
			})
			.catch(failedDeliveryResult);
		if (!result.succeeded) {
			throw NOTIFICATION_CHANNEL_ERRORS.testFailed(
				deliveryFailureReason(result)
			);
		}
		clearDeliveryTargetFailure(channel);
		channel.lastSucceededAt = now;
		await this.entityManager.flush();
	}

	async require(
		organizationId: string,
		channelId: string
	): Promise<NotificationChannel> {
		const channel = await this.entityManager.findOne(NotificationChannel, {
			id: channelId,
			organizationId,
		});
		if (!channel) throw NOTIFICATION_CHANNEL_ERRORS.notFound();
		return channel;
	}

	private toDto(channel: NotificationChannel): NotificationChannelDto {
		return toNotificationChannelDto(channel, this.cipher.open(channel));
	}

	private async validate(
		organizationId: string,
		config: NotificationChannelConfig
	): Promise<void> {
		if (config.type === NotificationChannelType.EMAIL) {
			const verified = new Set(
				await verifiedMemberEmails(
					this.entityManager,
					organizationId,
					config.toAddresses
				)
			);
			const unverified = config.toAddresses.filter(
				(address) => !verified.has(address)
			);
			if (unverified.length > 0) {
				throw NOTIFICATION_CHANNEL_ERRORS.recipientNotVerified(unverified);
			}
			return;
		}
		for (const destination of channelDestinations(config)) {
			await this.validateDestination(destination);
		}
	}

	private async validateDestination(destination: string): Promise<void> {
		try {
			await this.http.validateDestination(destination);
		} catch (error) {
			if (error instanceof OutboundDestinationError) {
				throw NOTIFICATION_CHANNEL_ERRORS.destinationRejected(error.message);
			}
			throw error;
		}
	}
}

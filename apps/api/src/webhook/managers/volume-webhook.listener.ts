/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { VolumeEvents } from '../../volume/constants/volume-events.constants';
import type { VolumeCreatedEvent } from '../../volume/events/volume-created.event';
import type { VolumeStateUpdatedEvent } from '../../volume/events/volume-state-updated.event';
import type { WebhookPublication } from '../types/webhook-payload.types';
import {
	volumeCreatedWebhook,
	volumeStateWebhook,
} from '../utils/domain-webhook.util';
import { publishWebhook } from '../utils/webhook-publish.util';

@Injectable()
export class VolumeWebhookListener {
	constructor(private readonly entityManager: EntityManager) {}

	@OnAsyncEvent({ event: VolumeEvents.CREATED })
	handleVolumeCreated({ volume }: VolumeCreatedEvent): Promise<void> {
		return this.publish(volumeCreatedWebhook(volume));
	}

	@OnAsyncEvent({ event: VolumeEvents.STATE_UPDATED })
	handleVolumeStateUpdated({
		volume,
		oldState,
	}: VolumeStateUpdatedEvent): Promise<void> {
		return this.publish(volumeStateWebhook(volume, oldState));
	}

	private async publish(publication: WebhookPublication | null): Promise<void> {
		if (!publication) return;
		await this.entityManager
			.fork()
			.transactional((manager) => publishWebhook(manager, publication));
	}
}

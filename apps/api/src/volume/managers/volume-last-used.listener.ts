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
import { OnEvent } from '@nestjs/event-emitter';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { SandboxEvents } from '../../sandbox/constants/sandbox-events.constants';
import { SandboxCreatedEvent } from '../../sandbox/events/sandbox-create.event';
import { Volume } from '../entities/volume.entity';

const VOLUME_LAST_USED_THROTTLE_MS = 60_000;

@Injectable()
export class VolumeLastUsedListener {
	constructor(private readonly entityManager: EntityManager) {}

	@OnEvent(SandboxEvents.CREATED)
	@IsolatedEntityManagerContext()
	private async handleSandboxCreatedEvent(
		event: SandboxCreatedEvent
	): Promise<void> {
		if (!event.sandbox.volumes.length) {
			return;
		}
		const lastUsedAt = event.sandbox.createdAt;
		const staleBefore = new Date(
			lastUsedAt.getTime() - VOLUME_LAST_USED_THROTTLE_MS
		);
		const volumes = await this.entityManager.find(Volume, {
			id: { $in: event.sandbox.volumes.map(({ volumeId }) => volumeId) },
			$or: [{ lastUsedAt: null }, { lastUsedAt: { $lt: staleBefore } }],
		});
		for (const volume of volumes) {
			volume.lastUsedAt = lastUsedAt;
		}
		await this.entityManager.flush();
	}
}

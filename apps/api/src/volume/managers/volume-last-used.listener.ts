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
import { WorkloadEvents } from '../../workload/constants/workload-events.constants';
import { WorkloadCreatedEvent } from '../../workload/events/workload-created.event';
import { Volume } from '../entities/volume.entity';

const VOLUME_LAST_USED_THROTTLE_MS = 60_000;

@Injectable()
export class VolumeLastUsedListener {
	constructor(private readonly entityManager: EntityManager) {}

	@OnEvent(WorkloadEvents.CREATED)
	@IsolatedEntityManagerContext()
	private async handleWorkloadCreatedEvent(
		event: WorkloadCreatedEvent
	): Promise<void> {
		if (!event.workload.volumes.length) {
			return;
		}
		const lastUsedAt = event.workload.createdAt;
		const staleBefore = new Date(
			lastUsedAt.getTime() - VOLUME_LAST_USED_THROTTLE_MS
		);
		const volumes = await this.entityManager.find(Volume, {
			id: { $in: event.workload.volumes.map(({ volumeId }) => volumeId) },
			$or: [{ lastUsedAt: null }, { lastUsedAt: { $lt: staleBefore } }],
		});
		for (const volume of volumes) {
			volume.lastUsedAt = lastUsedAt;
		}
		await this.entityManager.flush();
	}
}

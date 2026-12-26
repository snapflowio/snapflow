/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ExposureBackend } from '../../entities/exposure-backend.entity';
import { EXPOSURE_BACKEND_STATE } from '../../enums/exposure-backend-state.enum';
import { lockBackends, lockExposures } from '../../utils/network-lock.util';
import { ExposureReconciliationQueueService } from './exposure-reconciliation-queue.service';

@Injectable()
export class ExposureDrainService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly reconciliationQueue: ExposureReconciliationQueueService
	) {}

	async complete(edgeId: string, backendIds: readonly string[]): Promise<void> {
		if (backendIds.length === 0) return;
		await this.entityManager.transactional(
			(manager) => this.completeDrains(manager, edgeId, backendIds),
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	private async completeDrains(
		manager: EntityManager,
		edgeId: string,
		backendIds: readonly string[]
	): Promise<void> {
		const observedAt = await databaseNow(manager);
		const stillDraining = {
			edgeId,
			state: EXPOSURE_BACKEND_STATE.DRAINING,
			drainDeadline: { $gt: observedAt },
		};
		const planned = await manager.find(
			ExposureBackend,
			{ ...stillDraining, id: { $in: [...backendIds] } },
			{ fields: ['exposureId'], disableIdentityMap: true }
		);
		if (planned.length === 0) return;
		const exposures = await lockExposures(
			manager,
			planned.map(({ exposureId }) => exposureId)
		);
		const drained = await lockBackends(
			manager,
			planned.map(({ id }) => id),
			stillDraining
		);
		for (const backend of drained) backend.drainDeadline = observedAt;
		await manager.flush();
		const drainedExposureIds = new Set(
			drained.map(({ exposureId }) => exposureId)
		);
		for (const { id, generation } of exposures) {
			if (!drainedExposureIds.has(id)) continue;
			await this.reconciliationQueue.enqueue(manager, id, generation);
		}
	}
}

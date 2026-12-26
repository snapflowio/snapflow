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
import { ExposureReconciliationQueueService } from '../../../networking/services/exposure/exposure-reconciliation-queue.service';
import { NetworkControlVersionService } from '../../../networking/services/network-control-version.service';
import { lockLiveMachineBindings } from '../../../networking/utils/network-lock.util';

@Injectable()
export class MachineEdgeFenceService {
	constructor(
		private readonly versions: NetworkControlVersionService,
		private readonly exposureQueue: ExposureReconciliationQueueService
	) {}

	resumeRoutes(manager: EntityManager, machineId: string): Promise<void> {
		return this.exposureQueue.resumeMachine(manager, machineId);
	}

	async republish(
		manager: EntityManager,
		machineId: string,
		observedAt: Date
	): Promise<void> {
		const bindings = await lockLiveMachineBindings(manager, machineId);
		await this.versions.bumpEdges(
			manager,
			bindings.map((binding) => binding.edgeId),
			observedAt
		);
	}
}

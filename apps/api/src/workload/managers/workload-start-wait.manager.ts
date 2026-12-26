/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { START_WAIT_BATCH_SIZE } from '../constants/workload-state-wait.constants';
import { Workload } from '../entities/workload.entity';
import { WorkloadStartWaitService } from '../services/lifecycle/workload-start-wait.service';

@Injectable()
export class WorkloadStartWaitManager {
	private readonly logger = new Logger(WorkloadStartWaitManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly startWaits: WorkloadStartWaitService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async settleStartWaits(): Promise<void> {
		const now = await databaseNow(this.entityManager);
		const waiting = await this.entityManager.find(
			Workload,
			{ startWaitUntil: { $ne: null } },
			{ limit: START_WAIT_BATCH_SIZE, orderBy: { startWaitUntil: 'ASC' } }
		);
		await settleSequentially(waiting, (workload) =>
			this.startWaits
				.settle(workload, now)
				.catch((error: unknown) =>
					this.logger.error(
						`Could not settle the start wait of workload ${workload.id}`,
						error
					)
				)
		);
	}
}

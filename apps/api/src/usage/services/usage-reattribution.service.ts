/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Workload } from '../../workload/entities/workload.entity';
import { usageAttribution } from '../queries/usage-attribution.query';
import { sandboxUsageMode } from '../utils/usage-mode.util';
import { UsageLockService } from './usage-lock.service';
import { UsagePeriodService } from './usage-period.service';

@Injectable()
export class UsageReattributionService {
	private readonly logger = new Logger(UsageReattributionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: UsageLockService,
		private readonly periods: UsagePeriodService
	) {}

	async afterMove(workloadId: string): Promise<void> {
		try {
			await this.locks.withSandboxLock(workloadId, () =>
				this.splitOpenPeriod(workloadId)
			);
		} catch (error) {
			this.logger.error(
				`Usage of workload ${workloadId} follows its move with the next accounting window`,
				error
			);
		}
	}

	private async splitOpenPeriod(workloadId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const workload = await manager.findOne(
				Workload,
				{ id: workloadId },
				{ lockMode: LockMode.PESSIMISTIC_READ }
			);
			const current = await this.periods.lockOpen(manager, workloadId);
			if (!current) return;
			if (!workload || sandboxUsageMode(workload) !== current.mode) return;
			const { environmentId, projectId } = await usageAttribution(
				manager,
				workload
			);
			if (
				current.environmentId === environmentId &&
				current.projectId === projectId
			) {
				return;
			}
			await this.periods.split(
				manager,
				current,
				workload,
				await databaseNow(manager)
			);
		});
	}
}

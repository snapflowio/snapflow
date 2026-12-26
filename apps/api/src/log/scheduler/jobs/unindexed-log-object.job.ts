/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { LOG_ORPHAN_SWEEP } from '../../constants/log.constants';
import { LogDeletionService } from '../../services/log-deletion.service';

@Injectable()
export class UnindexedLogObjectJob {
	private readonly logger = new Logger(UnindexedLogObjectJob.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly deletion: LogDeletionService
	) {}

	@ScheduledJob(LOG_ORPHAN_SWEEP.EXPRESSION, {
		name: LOG_ORPHAN_SWEEP.JOB,
		exclusive: {
			key: LOG_ORPHAN_SWEEP.LOCK_KEY,
			leaseSeconds: LOG_ORPHAN_SWEEP.LOCK_TTL_SECONDS,
		},
	})
	async deleteUnindexed(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const expired = await this.deletion.deleteExpiredReservations(manager, now);
		if (expired > 0) {
			this.logger.log(`Deleted ${expired} expired log chunk reservations`);
		}
		const deleted = await this.deletion.deleteUnindexed(manager, now);
		if (deleted > 0) {
			this.logger.log(`Deleted ${deleted} log objects that were never indexed`);
		}
	}
}

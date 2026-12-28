/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { CronExpression } from '@nestjs/schedule';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { ACTIVITY_FLUSH_LOCK } from '../../constants/workload.constants';
import { WorkloadActivityService } from '../../services/runtime/workload-activity.service';

@Injectable()
export class WorkloadActivityJob {
	constructor(
		private readonly workloadActivityService: WorkloadActivityService
	) {}

	@ScheduledJob(CronExpression.EVERY_10_SECONDS, {
		name: 'flush-activity-to-db',
		exclusive: {
			key: ACTIVITY_FLUSH_LOCK.KEY,
			leaseSeconds: ACTIVITY_FLUSH_LOCK.TTL_SECONDS,
		},
	})
	flushActivityToDb(): Promise<void> {
		return this.workloadActivityService.flushActivityToDb();
	}
}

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
import { WORKLOAD_START_WAIT_JOB } from '../../constants/workload-state-wait.constants';
import { WorkloadStartWaitManager } from '../../managers/workload-start-wait.manager';

@Injectable()
export class WorkloadStartWaitJob {
	constructor(private readonly startWaitManager: WorkloadStartWaitManager) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: WORKLOAD_START_WAIT_JOB,
	})
	settleStartWaits(): Promise<void> {
		return this.startWaitManager.settleStartWaits();
	}
}

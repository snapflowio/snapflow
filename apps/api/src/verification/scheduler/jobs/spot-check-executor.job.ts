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
import {
	SPOT_CHECK,
	SPOT_CHECK_JOB,
} from '../../constants/spot-check.constants';
import { SpotCheckExecutorService } from '../../services/spot-check/spot-check-executor.service';

@Injectable()
export class SpotCheckExecutorJob {
	constructor(
		private readonly spotCheckExecutorService: SpotCheckExecutorService
	) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: SPOT_CHECK_JOB.EXECUTE,
		waitForCompletion: false,
		maximumRunSeconds: SPOT_CHECK.LOCK_TTL_SECONDS,
	})
	execute(): Promise<void> {
		return this.spotCheckExecutorService.execute();
	}
}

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
import { LOG_RETENTION } from '../../../log/constants/log.constants';
import { LogRetentionService } from '../../services/log-retention.service';

@Injectable()
export class LogRetentionJob {
	constructor(private readonly retention: LogRetentionService) {}

	@ScheduledJob(CronExpression.EVERY_HOUR, {
		name: LOG_RETENTION.JOB,
		exclusive: {
			key: LOG_RETENTION.LOCK_KEY,
			leaseSeconds: LOG_RETENTION.LOCK_TTL_SECONDS,
		},
	})
	prune(): Promise<void> {
		return this.retention.prune();
	}
}

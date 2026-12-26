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
import { METRIC_RETENTION } from '../../constants/metric.constants';
import { MetricRetentionService } from '../../services/metric-retention.service';

@Injectable()
export class MetricRetentionJob {
	constructor(private readonly retention: MetricRetentionService) {}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, { name: METRIC_RETENTION.JOB })
	prune(): Promise<void> {
		return this.retention.prune();
	}
}

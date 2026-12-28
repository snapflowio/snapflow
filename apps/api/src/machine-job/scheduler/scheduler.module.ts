/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { MachineJobModule } from '../machine-job.module';
import { JobLeaseExpiryJob } from './jobs/job-lease-expiry.job';
import { JobProjectionJob } from './jobs/job-projection.job';
import { JobProjectionMetricsService } from './services/job-projection-metrics.service';

@Module({
	imports: [MachineJobModule],
	providers: [JobLeaseExpiryJob, JobProjectionJob, JobProjectionMetricsService],
})
export class MachineJobSchedulerModule {}

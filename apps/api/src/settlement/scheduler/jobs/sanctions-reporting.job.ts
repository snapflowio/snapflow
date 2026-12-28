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
import { SANCTIONS_REPORTING_JOB } from '../../constants/sanctions.constants';
import { SanctionsReportingService } from '../../services/sanctions/sanctions-reporting.service';

@Injectable()
export class SanctionsReportingJob {
	constructor(private readonly reporting: SanctionsReportingService) {}

	@ScheduledJob(CronExpression.EVERY_HOUR, {
		name: SANCTIONS_REPORTING_JOB.DEADLINES,
		exclusive: { leaseSeconds: SANCTIONS_REPORTING_JOB.LOCK_TTL_SECONDS },
	})
	tick(): Promise<void> {
		return this.reporting.runDue();
	}
}

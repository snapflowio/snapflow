/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { ABUSE_THREAT_LIST_JOB } from '../../constants/abuse-threat-list.constants';
import { AbuseListedReportService } from '../../services/abuse-listed-report.service';

@Injectable()
export class AbuseThreatListJob {
	constructor(private readonly listedReports: AbuseListedReportService) {}

	@ScheduledJob(ABUSE_THREAT_LIST_JOB.expression, {
		name: ABUSE_THREAT_LIST_JOB.name,
		exclusive: { leaseSeconds: ABUSE_THREAT_LIST_JOB.lockTtlSeconds },
	})
	confirm(): Promise<void> {
		return this.listedReports.confirmUndecided();
	}
}

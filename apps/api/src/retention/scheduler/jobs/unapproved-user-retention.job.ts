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
import { UNAPPROVED_USER_RETENTION } from '../../../auth/constants/unapproved-user-retention.constants';
import { UnapprovedUserRetentionService } from '../../../auth/services/unapproved-user-retention.service';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';

@Injectable()
export class UnapprovedUserRetentionJob {
	constructor(private readonly retention: UnapprovedUserRetentionService) {}

	@ScheduledJob(CronExpression.EVERY_HOUR, {
		name: UNAPPROVED_USER_RETENTION.JOB,
		exclusive: { leaseSeconds: UNAPPROVED_USER_RETENTION.LOCK_TTL_SECONDS },
	})
	prune(): Promise<void> {
		return this.retention.prune();
	}
}

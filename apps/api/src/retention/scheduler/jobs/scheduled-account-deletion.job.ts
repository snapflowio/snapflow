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
import { AccountClosureJobService } from '../../../account-closure/services/account-closure-job.service';
import { SCHEDULED_ACCOUNT_DELETION } from '../../../auth/constants/account-deletion.constants';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';

@Injectable()
export class ScheduledAccountDeletionJob {
	constructor(private readonly closures: AccountClosureJobService) {}

	@ScheduledJob(CronExpression.EVERY_10_MINUTES, {
		name: SCHEDULED_ACCOUNT_DELETION.JOB,
		exclusive: { leaseSeconds: SCHEDULED_ACCOUNT_DELETION.LOCK_TTL_SECONDS },
	})
	advanceAccountClosures(): Promise<void> {
		return this.closures.advancePending();
	}
}

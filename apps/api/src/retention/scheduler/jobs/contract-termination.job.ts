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
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { CONTRACT_TERMINATION } from '../../../legal/constants/contract-termination.constants';

@Injectable()
export class ContractTerminationJob {
	constructor(private readonly closures: AccountClosureJobService) {}

	@ScheduledJob(CronExpression.EVERY_DAY_AT_3AM, {
		name: CONTRACT_TERMINATION.JOB,
		exclusive: { leaseSeconds: CONTRACT_TERMINATION.LOCK_TTL_SECONDS },
	})
	deleteEndedAccounts(): Promise<void> {
		return this.closures.closeEndedAccounts();
	}
}

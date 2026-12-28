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
import { SANCTIONS_ENFORCEMENT } from '../../constants/sanctions-enforcement.constants';
import { SanctionsEnforcementService } from '../../services/sanctions/sanctions-enforcement.service';

@Injectable()
export class SanctionsEnforcementJob {
	constructor(private readonly enforcement: SanctionsEnforcementService) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: SANCTIONS_ENFORCEMENT.JOB,
		exclusive: { leaseSeconds: SANCTIONS_ENFORCEMENT.LOCK_TTL_SECONDS },
	})
	tick(): Promise<void> {
		return this.enforcement.enforceDue();
	}
}

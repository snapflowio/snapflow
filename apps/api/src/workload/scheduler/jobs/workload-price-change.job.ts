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
import { WORKLOAD_PRICE_JOB } from '../../constants/workload-placement.constants';
import { WorkloadPriceChangeManager } from '../../managers/workload-price-change.manager';

@Injectable()
export class WorkloadPriceChangeJob {
	constructor(private readonly priceChanges: WorkloadPriceChangeManager) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: WORKLOAD_PRICE_JOB.PRICE_CHANGE,
		exclusive: { leaseSeconds: WORKLOAD_PRICE_JOB.LOCK_TTL_SECONDS },
	})
	applyPriceChanges(): Promise<void> {
		return this.priceChanges.applyPriceChanges();
	}
}

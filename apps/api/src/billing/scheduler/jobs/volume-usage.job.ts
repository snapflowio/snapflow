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
import { VOLUME_USAGE } from '../../constants/billing.constants';
import { VolumeUsageMeteringService } from '../../services/volume/volume-usage-metering.service';
import { VolumeUsageReconciliationService } from '../../services/volume/volume-usage-reconciliation.service';

@Injectable()
export class VolumeUsageJob {
	constructor(
		private readonly metering: VolumeUsageMeteringService,
		private readonly reconciliation: VolumeUsageReconciliationService
	) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: VOLUME_USAGE.METERING_JOB,
		exclusive: { leaseSeconds: VOLUME_USAGE.LOCK_TTL_SECONDS },
	})
	meter(): Promise<void> {
		return this.metering.meter();
	}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: VOLUME_USAGE.RECONCILIATION_JOB,
	})
	reconcile(): Promise<void> {
		return this.reconciliation.reconcilePending();
	}
}

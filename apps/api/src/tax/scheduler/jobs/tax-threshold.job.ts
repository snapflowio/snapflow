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
import {
	TAX_RECORD_PURGE_JOB,
	TAX_THRESHOLD_JOB,
} from '../../constants/tax.constants';
import { TaxThresholdService } from '../../services/tax-threshold.service';

@Injectable()
export class TaxThresholdJob {
	constructor(private readonly thresholds: TaxThresholdService) {}

	@ScheduledJob(TAX_THRESHOLD_JOB.EXPRESSION, {
		name: TAX_THRESHOLD_JOB.NAME,
		exclusive: { leaseSeconds: TAX_THRESHOLD_JOB.LEASE_SECONDS },
	})
	run(): Promise<void> {
		return this.thresholds.run();
	}

	@ScheduledJob(TAX_RECORD_PURGE_JOB.EXPRESSION, {
		name: TAX_RECORD_PURGE_JOB.NAME,
		exclusive: { leaseSeconds: TAX_RECORD_PURGE_JOB.LEASE_SECONDS },
	})
	purge(): Promise<void> {
		return this.thresholds.purge();
	}
}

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
import { SETTLEMENT_ALERT_PUBLISHING } from '../../constants/settlement-alert.constants';
import { SettlementAlertPublisherService } from '../../services/alerts/settlement-alert-publisher.service';

@Injectable()
export class SettlementAlertPublisherJob {
	constructor(private readonly publisher: SettlementAlertPublisherService) {}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: SETTLEMENT_ALERT_PUBLISHING.JOB,
		maintenanceExempt: true,
		exclusive: { leaseSeconds: SETTLEMENT_ALERT_PUBLISHING.LOCK_TTL_SECONDS },
	})
	publish(): Promise<void> {
		return this.publisher.publish();
	}
}

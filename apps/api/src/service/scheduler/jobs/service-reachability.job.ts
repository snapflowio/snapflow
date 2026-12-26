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
import { SERVICE_REACHABILITY } from '../../constants/service-reachability.constants';
import { ServiceReachabilityService } from '../../services/runtime/service-reachability.service';

@Injectable()
export class ServiceReachabilityJob {
	constructor(private readonly reachability: ServiceReachabilityService) {}

	@ScheduledJob(SERVICE_REACHABILITY.EXPRESSION, {
		name: SERVICE_REACHABILITY.JOB,
		exclusive: { leaseSeconds: SERVICE_REACHABILITY.LOCK_TTL_SECONDS },
	})
	check(): Promise<void> {
		return this.reachability.checkDue();
	}
}

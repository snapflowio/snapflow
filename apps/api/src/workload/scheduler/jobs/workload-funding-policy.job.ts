/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { FUNDING_POLICY } from '../../../billing/constants/funding.constants';
import { ScheduledJob } from '../../../common/decorators/scheduled-job.decorator';
import { WorkloadFundingPolicyService } from '../../services/runtime/workload-funding-policy.service';

@Injectable()
export class WorkloadFundingPolicyJob {
	constructor(
		private readonly workloadFundingPolicyService: WorkloadFundingPolicyService
	) {}

	@ScheduledJob(FUNDING_POLICY.jobSchedule, {
		name: FUNDING_POLICY.jobName,
	})
	apply(): Promise<void> {
		return this.workloadFundingPolicyService.apply();
	}
}

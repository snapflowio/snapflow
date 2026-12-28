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
import { LIFECYCLE_WORKER_LOCK_TTL_SECONDS } from '../../constants/workload.constants';
import { WorkloadIdlePolicyManager } from '../../managers/workload-idle-policy.manager';

@Injectable()
export class WorkloadIdlePolicyJob {
	constructor(
		private readonly workloadIdlePolicyManager: WorkloadIdlePolicyManager
	) {}

	@ScheduledJob(CronExpression.EVERY_5_SECONDS, {
		name: 'preempted-archive-check',
		exclusive: {
			key: 'preempted-archive-check-worker-selected',
			leaseSeconds: LIFECYCLE_WORKER_LOCK_TTL_SECONDS,
		},
	})
	preemptedArchiveCheck(): Promise<void> {
		return this.workloadIdlePolicyManager.preemptedArchiveCheck();
	}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: 'offline-machine-archive-check',
		exclusive: {
			key: 'offline-machine-archive-check-worker-selected',
			leaseSeconds: LIFECYCLE_WORKER_LOCK_TTL_SECONDS,
		},
	})
	offlineMachineArchiveCheck(): Promise<void> {
		return this.workloadIdlePolicyManager.offlineMachineArchiveCheck();
	}
}

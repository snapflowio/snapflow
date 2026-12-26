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
import {
	ARCHIVED_STATE_SYNC_LOCK_TTL_SECONDS,
	UNAVAILABLE_MACHINE_SYNC,
} from '../../constants/workload.constants';
import { WorkloadSyncScheduler } from '../../managers/workload-sync-scheduler.manager';

@Injectable()
export class WorkloadSyncSchedulerJob {
	constructor(private readonly workloadSyncScheduler: WorkloadSyncScheduler) {}

	@ScheduledJob(CronExpression.EVERY_10_SECONDS, {
		name: 'sync-states-per-machine-locked',
	})
	syncStates(): Promise<void> {
		return this.workloadSyncScheduler.syncStates();
	}

	@ScheduledJob(CronExpression.EVERY_5_SECONDS, {
		name: 'sync-restoring-states',
	})
	syncRestoringStates(): Promise<void> {
		return this.workloadSyncScheduler.syncRestoringStates();
	}

	@ScheduledJob(CronExpression.EVERY_MINUTE, {
		name: UNAVAILABLE_MACHINE_SYNC.JOB,
		exclusive: { leaseSeconds: UNAVAILABLE_MACHINE_SYNC.LOCK_TTL_SECONDS },
	})
	syncPendingOnUnavailableMachines(): Promise<void> {
		return this.workloadSyncScheduler.syncPendingOnUnavailableMachines();
	}

	@ScheduledJob(CronExpression.EVERY_10_SECONDS, {
		name: 'sync-archived-states',
		exclusive: { leaseSeconds: ARCHIVED_STATE_SYNC_LOCK_TTL_SECONDS },
	})
	syncArchivedStates(): Promise<void> {
		return this.workloadSyncScheduler.syncArchivedStates();
	}
}

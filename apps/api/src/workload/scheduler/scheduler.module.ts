/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { RedisConnectionModule } from '../../infra/redis/redis.module';
import { WorkloadModule } from '../workload.module';
import { BackupJob } from './jobs/backup/backup.job';
import { BackupMaintenanceJob } from './jobs/backup/backup-maintenance.job';
import { DrainingMachineJob } from './jobs/draining-machine.job';
import { PresentHostGpuJob } from './jobs/present-host-gpu.job';
import { UnobservedCreateReassignmentJob } from './jobs/unobserved-create-reassignment.job';
import { VolumeBackupScheduleJob } from './jobs/volume-backup-schedule.job';
import { WorkloadActivityJob } from './jobs/workload-activity.job';
import { WorkloadFundingPolicyJob } from './jobs/workload-funding-policy.job';
import { WorkloadIdlePolicyJob } from './jobs/workload-idle-policy.job';
import { WorkloadPriceChangeJob } from './jobs/workload-price-change.job';
import { WorkloadStartWaitJob } from './jobs/workload-start-wait.job';
import { WorkloadSyncSchedulerJob } from './jobs/workload-sync-scheduler.job';

@Module({
	imports: [RedisConnectionModule, WorkloadModule],
	providers: [
		BackupJob,
		BackupMaintenanceJob,
		DrainingMachineJob,
		PresentHostGpuJob,
		UnobservedCreateReassignmentJob,
		VolumeBackupScheduleJob,
		WorkloadActivityJob,
		WorkloadFundingPolicyJob,
		WorkloadIdlePolicyJob,
		WorkloadPriceChangeJob,
		WorkloadStartWaitJob,
		WorkloadSyncSchedulerJob,
	],
})
export class WorkloadSchedulerModule {}

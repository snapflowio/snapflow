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
import { ServiceModule } from '../../service/service.module';
import { WorkloadModule } from '../../workload/workload.module';
import { MachineModule } from '../machine.module';
import { MachineRevocationRestoreService } from '../services/machine-revocation-restore.service';
import { MachineDecommissionJob } from './jobs/machine-decommission.job';
import { MachineHealthJob } from './jobs/machine-health.job';
import { MachineReassessmentJob } from './jobs/machine-reassessment.job';
import { MachineReliabilityRetentionJob } from './jobs/machine-reliability-retention.job';
import { MachineRevocationRestoreJob } from './jobs/machine-revocation-restore.job';
import { MachineTrafficResetJob } from './jobs/machine-traffic-reset.job';

@Module({
	imports: [
		RedisConnectionModule,
		MachineModule,
		ServiceModule,
		WorkloadModule,
	],
	providers: [
		MachineDecommissionJob,
		MachineHealthJob,
		MachineReassessmentJob,
		MachineReliabilityRetentionJob,
		MachineRevocationRestoreJob,
		MachineRevocationRestoreService,
		MachineTrafficResetJob,
	],
})
export class MachineSchedulerModule {}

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
import { ServiceModule } from '../service.module';
import { LostMachineRelocationJob } from './jobs/lost-machine-relocation.job';
import { ServiceReachabilityJob } from './jobs/service-reachability.job';
import { ServiceRolloutRecoveryJob } from './jobs/service-rollout-recovery.job';
import { ServiceRuntimeStateJob } from './jobs/service-runtime-state.job';

@Module({
	imports: [RedisConnectionModule, ServiceModule],
	providers: [
		LostMachineRelocationJob,
		ServiceReachabilityJob,
		ServiceRolloutRecoveryJob,
		ServiceRuntimeStateJob,
	],
})
export class ServiceSchedulerModule {}

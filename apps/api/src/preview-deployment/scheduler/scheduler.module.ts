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
import { PreviewDeploymentModule } from '../preview-deployment.module';
import { ClosedPullRequestSweepJob } from './jobs/closed-pull-request-sweep.job';
import { PreviewRecoveryJob } from './jobs/preview-recovery.job';
import { PreviewWorkloadSweepJob } from './jobs/preview-workload-sweep.job';

@Module({
	imports: [RedisConnectionModule, PreviewDeploymentModule],
	providers: [
		ClosedPullRequestSweepJob,
		PreviewRecoveryJob,
		PreviewWorkloadSweepJob,
	],
})
export class PreviewDeploymentSchedulerModule {}

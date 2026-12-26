/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { DeploymentModule } from '../deployment.module';
import { DeploymentQueueJob } from './jobs/deployment-queue.job';
import { DeploymentRetentionJob } from './jobs/deployment-retention.job';
import { DeploymentRunJob } from './jobs/deployment-run.job';
import { RollbackCopyJob } from './jobs/rollback-copy.job';
import { RollbackDiscardJob } from './jobs/rollback-discard.job';

@Module({
	imports: [DeploymentModule],
	providers: [
		DeploymentQueueJob,
		DeploymentRetentionJob,
		DeploymentRunJob,
		RollbackCopyJob,
		RollbackDiscardJob,
	],
})
export class DeploymentSchedulerModule {}

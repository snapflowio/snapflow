/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { AccountClosureModule } from '../../account-closure/account-closure.module';
import { AuthModule } from '../../auth/auth.module';
import { BillingModule } from '../../billing/billing.module';
import { RedisConnectionModule } from '../../infra/redis/redis.module';
import { LogModule } from '../../log/log.module';
import { ObjectStorageModule } from '../../object-storage/object-storage.module';
import { DataRetentionService } from '../services/data-retention.service';
import { LogRetentionService } from '../services/log-retention.service';
import { ContractTerminationJob } from './jobs/contract-termination.job';
import { DataRetentionJob } from './jobs/data-retention.job';
import { LogRetentionJob } from './jobs/log-retention.job';
import { ScheduledAccountDeletionJob } from './jobs/scheduled-account-deletion.job';
import { UnapprovedUserRetentionJob } from './jobs/unapproved-user-retention.job';

@Module({
	imports: [
		AccountClosureModule,
		AuthModule,
		BillingModule,
		LogModule,
		ObjectStorageModule,
		RedisConnectionModule,
	],
	providers: [
		ContractTerminationJob,
		DataRetentionService,
		DataRetentionJob,
		LogRetentionService,
		LogRetentionJob,
		ScheduledAccountDeletionJob,
		UnapprovedUserRetentionJob,
	],
})
export class RetentionSchedulerModule {}

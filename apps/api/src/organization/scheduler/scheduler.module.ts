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
import { OrganizationModule } from '../organization.module';
import { OrganizationEnforcementModule } from '../organization-enforcement.module';
import { OrganizationQuotaTierJob } from './jobs/organization-quota-tier.job';
import { OrganizationSuspensionJob } from './jobs/organization-suspension.job';
import { SuspendedServiceRestoreJob } from './jobs/suspended-service-restore.job';

@Module({
	imports: [
		RedisConnectionModule,
		OrganizationEnforcementModule,
		OrganizationModule,
	],
	providers: [
		OrganizationQuotaTierJob,
		OrganizationSuspensionJob,
		SuspendedServiceRestoreJob,
	],
})
export class OrganizationSchedulerModule {}

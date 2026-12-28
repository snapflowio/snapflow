/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { MachineVolumeReading } from './entities/machine-volume-reading.entity';
import { VolumeUsagePeriod } from './entities/volume-usage-period.entity';
import { WorkloadBillableUsage } from './entities/workload-billable-usage.entity';
import { WorkloadUsagePeriod } from './entities/workload-usage-period.entity';
import { UsageDriftReconcilerService } from './services/usage-drift-reconciler.service';
import { UsageLifecycleService } from './services/usage-lifecycle.service';
import { UsageLockService } from './services/usage-lock.service';
import { UsagePeriodService } from './services/usage-period.service';
import { UsageReattributionService } from './services/usage-reattribution.service';
import { UsageWindowRotationService } from './services/usage-window-rotation.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			WorkloadUsagePeriod,
			WorkloadBillableUsage,
			VolumeUsagePeriod,
			MachineVolumeReading,
		]),
		RedisConnectionModule,
	],
	providers: [
		UsageLockService,
		UsagePeriodService,
		UsageLifecycleService,
		UsageDriftReconcilerService,
		UsageReattributionService,
		UsageWindowRotationService,
	],
	exports: [
		UsageDriftReconcilerService,
		UsagePeriodService,
		UsageReattributionService,
		UsageWindowRotationService,
	],
})
export class UsageModule {}
